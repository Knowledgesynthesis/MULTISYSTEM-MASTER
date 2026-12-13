import type { Pillar, Topic } from './types';
import { DOMAINS } from './all';

export const PILLARS: Record<Pillar, { name: string; blurb: string; hue: number }> = {
  critical: { name: 'Critical physiology', blurb: 'Sepsis, DKA/HHS, acid-base', hue: 0 },
  immune: { name: 'Immune and vasculitis', blurb: 'SLE, RA, vasculitis, Kawasaki/MIS-C', hue: 280 },
  infection: { name: 'Infections', blurb: 'HIV, TB, meningitis, pneumonia, STIs, endocarditis', hue: 145 },
  tox: { name: 'Toxicology', blurb: 'Toxidromes, overdoses, alcohols, cardiotoxins', hue: 35 },
  skin: { name: 'Skin as a systemic clue', blurb: 'SJS/TEN, DRESS, blistering, rash patterns', hue: 330 },
};

export const PILLAR_ORDER: Pillar[] = ['critical', 'immune', 'infection', 'tox', 'skin'];

export const TOPICS: Topic[] = DOMAINS.flatMap((d) => d.topics);
export const TOPIC: Record<string, Topic> = Object.fromEntries(TOPICS.map((t) => [t.id, t]));
