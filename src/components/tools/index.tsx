import type { ReactElement } from 'react';
import { TOOLS_ENGINES_A } from './EnginesA';
import { TOOLS_ENGINES_B } from './EnginesB';
import { TOOLS_CRITICAL } from './Critical';
import { TOOLS_IMMUNE } from './Immune';
import { TOOLS_INFECTION } from './Infection';
import { TOOLS_TOX } from './Tox';
import { TOOLS_SKIN } from './Skin';

/** Every interactive tool, by the key topics use. */
export const TOOLS: Record<string, () => ReactElement> = {
  ...TOOLS_ENGINES_A, ...TOOLS_ENGINES_B, ...TOOLS_CRITICAL, ...TOOLS_IMMUNE, ...TOOLS_INFECTION, ...TOOLS_TOX, ...TOOLS_SKIN,
};
