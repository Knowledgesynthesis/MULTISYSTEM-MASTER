import type { Source } from './types';
import { SOURCES as A, NOT_CONFIRMED as NA } from './core/enginesA';
import { SOURCES as B, NOT_CONFIRMED as NB } from './core/enginesB';

/** Sources cited by the shared engines and pages, not owned by one domain. */
export const CORE_SOURCES: Source[] = [...A, ...B];
export const CORE_NOT_CONFIRMED: string[] = [...NA, ...NB];
