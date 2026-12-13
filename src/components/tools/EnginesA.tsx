/* eslint-disable react-refresh/only-export-components */
import type { ReactElement } from 'react';
import ShockSim from '@/components/engines/a/ShockSim';
import DkaEngine from '@/components/engines/a/DkaEngine';
import AcidBase from '@/components/engines/a/AcidBase';

/** Flagship engines, group A: septic shock, DKA/HHS, acid-base. */
export const TOOLS_ENGINES_A: Record<string, () => ReactElement> = {
  'shock-sim': () => <ShockSim />,
  'dka-engine': () => <DkaEngine />,
  'acid-base': () => <AcidBase />,
};
