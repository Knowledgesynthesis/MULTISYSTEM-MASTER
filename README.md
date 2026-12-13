# Multisystem Master

Sepsis and shock, DKA/HHS and acid-base, autoimmune disease and vasculitis, infections, toxicology, and the skin as a systemic clue. Each topic is built around tools you can move: a shock simulator, a DKA treatment engine, an acid-base interpreter, an acetaminophen nomogram, generated toxic ECG strips, an HIV course timeline, skin-layer cross-sections, criteria scorers and decision pathways. Every criterion, threshold, dose and formula links to the guideline, consensus paper, trial or FDA label it comes from.

Live: https://multisystem-master.vercel.app

## What is inside

| Pillar | Topics |
| --- | --- |
| Critical physiology | Sepsis and shock (SOFA-2, Sepsis-3, SSC 2026), pediatric sepsis (Phoenix, febrile infant), DKA and HHS, acid-base |
| Immune and vasculitis | SLE, rheumatoid arthritis, vasculitis (ANCA, GCA), Kawasaki disease and MIS-C |
| Infections | HIV, tuberculosis, meningitis, pneumonia, sexually transmitted infections, endocarditis |
| Toxicology | Toxidromes and antidotes, acetaminophen and salicylate, toxic alcohols and withdrawal, cardiotoxic drugs |
| Skin as a systemic clue | Severe cutaneous reactions (SJS/TEN, DRESS), blistering disease, rash patterns |

Plus 185 practice questions with explanations, branching cases, spaced-repetition flashcards, a formula sheet with calculators, and a sources page that lists what could not be confirmed in full text.

## Develop

```bash
npm ci
npm run dev
npm run check   # content integrity: every source cited, every tool placed, self-tests of the clinical math
npm run build   # type-checks, runs the check, then builds
```

Stack: Vite, React 18, TypeScript, Tailwind, zustand (progress saved in the browser), react-router, vite-plugin-pwa (works offline after the first visit). Deployed on Vercel from `main`.

## Content layout

- `src/content/domains/*.ts`: sources, topics, questions, flashcards and cases per pillar
- `src/components/tools/*.tsx`: interactive tools, keyed by id
- `src/components/engines/`: simulators and generated tracings
- `src/lib/clinical/`: the clinical math, each file with self-tests run by `npm run check`
