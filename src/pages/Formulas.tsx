import { useEffect } from 'react';
import { Cite } from '@/components/ui/Cite';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';

interface F { name: string; formula: string; example: string; note?: string }
const GROUPS: { title: string; src: string[]; items: F[] }[] = [
  {
    title: 'Diagnostic tests',
    src: ['altman-sens', 'altman-ppv', 'deeks-lr'],
    items: [
      { name: 'Sensitivity', formula: 'TP / (TP + FN)', example: '90 of 100 diseased test positive → 90%', note: 'High sensitivity, a negative rules out (SnNOut).' },
      { name: 'Specificity', formula: 'TN / (TN + FP)', example: '950 of 1,000 healthy test negative → 95%', note: 'High specificity, a positive rules in (SpPIn).' },
      { name: 'Positive predictive value', formula: 'TP / (TP + FP)', example: 'Prevalence 1%, sens 90%, spec 90% → 9 / (9 + 99) ≈ 8%', note: 'Falls as prevalence falls.' },
      { name: 'Negative predictive value', formula: 'TN / (TN + FN)', example: 'Same test → 891 / (891 + 1) ≈ 99.9%', note: 'Rises as prevalence falls.' },
      { name: 'Likelihood ratio +', formula: 'sens / (1 − spec)', example: '0.9 / 0.1 = 9', note: '>10 large shift; 5–10 moderate; 2–5 small.' },
      { name: 'Likelihood ratio −', formula: '(1 − sens) / spec', example: '0.1 / 0.9 ≈ 0.11', note: '<0.1 large shift; 0.1–0.2 moderate.' },
      { name: 'Post-test probability', formula: 'post-odds = pre-odds × LR;  odds = p / (1 − p);  p = odds / (1 + odds)', example: 'Pre 20% (odds 0.25) × LR 9 = 2.25 → 69%' },
    ],
  },
  {
    title: 'Risk and effect measures',
    src: ['cdc-ss1978-3', 'zhang-yu-1998'],
    items: [
      { name: 'Absolute risk reduction', formula: 'ARR = CER − EER', example: '10% − 6% = 4 percentage points' },
      { name: 'Relative risk', formula: 'RR = EER / CER = [a/(a+b)] / [c/(c+d)]', example: '6% / 10% = 0.6' },
      { name: 'Relative risk reduction', formula: 'RRR = 1 − RR = ARR / CER', example: '1 − 0.6 = 40%', note: 'Same RRR gives a tiny ARR when baseline risk is low.' },
      { name: 'Number needed to treat', formula: 'NNT = 1 / ARR', example: '1 / 0.04 = 25 (round up)', note: 'Always state the time frame. NNH = 1 / ARI.' },
      { name: 'Odds ratio', formula: 'OR = ad / bc', example: 'Case-control: 40×80 / (20×60) ≈ 2.7', note: 'Approximates RR only when the outcome is rare (<10%). Otherwise RR = OR / [(1 − P0) + P0 × OR], P0 = risk in the unexposed.' },
      { name: 'Attributable risk (exposed)', formula: 'AR = Ie − Iu;  AR% = (RR − 1) / RR', example: 'RR 4 → 75% of cases in the exposed are due to exposure' },
      { name: 'Population attributable fraction', formula: 'PAF = Pe(RR − 1) / [1 + Pe(RR − 1)]', example: 'Pe 30%, RR 3 → 0.6 / 1.6 ≈ 38%', note: 'Use the Miettinen form, pc(RR − 1)/RR, when RR is confounder-adjusted.' },
      { name: 'Vaccine efficacy', formula: 'VE = 1 − RR = (ARU − ARV) / ARU', example: 'Attack rate 2% vaccinated, 20% unvaccinated → 90%' },
    ],
  },
  {
    title: 'Frequency and populations',
    src: ['cdc-ss1978-3', 'fine-herd'],
    items: [
      { name: 'Incidence proportion (risk)', formula: 'new cases / population at risk at start, over a stated time', example: '30 new cases / 1,000 at risk in a year = 3%' },
      { name: 'Incidence rate', formula: 'new cases / person-time', example: '12 cases / 4,000 person-years = 3 per 1,000 PY' },
      { name: 'Prevalence', formula: 'existing cases / population;  P ≈ I × D when rare and steady', example: 'I 2 per 1,000/yr × 5 yr ≈ 1%', note: 'Longer survival raises prevalence without changing incidence.' },
      { name: 'Attack rate', formula: 'ill / exposed in an outbreak', example: '45 ill of 60 who ate the salad = 75%' },
      { name: 'Case fatality', formula: 'deaths from the disease / people with the disease', example: '3 deaths / 150 cases = 2%', note: 'A proportion, not a rate; differs from mortality rate (deaths / population).' },
      { name: 'Standardized mortality ratio', formula: 'SMR = observed deaths / expected deaths', example: '45 / 30 = 1.5' },
      { name: 'Herd immunity threshold', formula: 'HIT = 1 − 1/R0;  critical coverage = HIT / VE', example: 'Measles R0 15 → 93%; with VE 97% → ~96%', note: 'Assumes homogeneous mixing.' },
    ],
  },
  {
    title: 'Inference',
    src: ['asa-p'],
    items: [
      { name: '95% confidence interval (mean)', formula: 'x̄ ± 1.96 × SD / √n', example: 'Mean 120, SD 15, n 100 → 117.1 to 122.9' },
      { name: '95% CI for a ratio', formula: 'exp(ln RR ± 1.96 × SE[ln RR])', example: 'Crosses 1 → not significant at α 0.05' },
      { name: 'Power', formula: '1 − β', example: 'β 0.2 → power 80%', note: 'Rises with sample size, effect size and α; falls with variance.' },
      { name: 'Sample size (two means)', formula: 'n per group ≈ 2(z₁₋α/₂ + z₁₋β)² σ² / Δ²', example: 'σ 10, Δ 5, α 0.05, power 80% → 2 × 7.85 × 100 / 25 ≈ 63' },
      { name: 'Bonferroni', formula: 'α per test = α / k', example: '20 tests → 0.0025', note: 'Chance of ≥1 false positive with k tests at 0.05: 1 − 0.95ᵏ (20 tests → 64%).' },
    ],
  },
];

export default function Formulas() {
  const visit = useProgress((s) => s.visit);
  useEffect(() => visit('formulas'), [visit]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Formulas</h1>
        <p className="mt-1 text-muted-foreground">Every formula you need, each with a worked example. Calculators sit at the bottom.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{g.title}</h2><Cite ids={g.src} /></div>
          <div className="overflow-hidden rounded-2xl border">
            {g.items.map((f) => (
              <div key={f.name} className="grid gap-1 border-b p-3 last:border-b-0 sm:grid-cols-[11rem_1fr]">
                <div className="text-sm font-semibold">{f.name}</div>
                <div className="space-y-0.5 text-sm">
                  <code className="block rounded bg-muted px-2 py-1 font-mono text-[13px]">{f.formula}</code>
                  <div className="text-muted-foreground">e.g. {f.example}</div>
                  {f.note && <div className="text-xs text-muted-foreground">{f.note}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Calculators</h2>
        {TOOLS.twobytwo()}
        {TOOLS.bayes()}
        {TOOLS.herd()}
      </section>
    </div>
  );
}
