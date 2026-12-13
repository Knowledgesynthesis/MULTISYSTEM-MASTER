import type { ReactElement } from 'react';
import { Nomogram } from '@/components/engines/b/Nomogram';
import { ToxEcg } from '@/components/engines/b/ToxEcg';
import { HivCourse } from '@/components/engines/b/HivCourse';
import { SkinLayers } from '@/components/engines/b/SkinLayers';

/** Flagship visual engines, group B: replicas of classic figures, made interactive. */
export const TOOLS_ENGINES_B: Record<string, () => ReactElement> = {
  'nomogram': () => <Nomogram />,
  'tox-ecg': () => <ToxEcg />,
  'hiv-course': () => <HivCourse />,
  'skin-layers': () => <SkinLayers />,
};
