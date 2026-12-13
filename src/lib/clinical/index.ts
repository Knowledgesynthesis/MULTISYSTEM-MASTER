import type { SelfTest } from './engines';
import { TESTS as engines } from './engines';
import { TESTS as engines2 } from './engines2';
import { TESTS as critical } from './critical';
import { TESTS as immune } from './immune';
import { TESTS as infection } from './infection';
import { TESTS as tox } from './tox';
import { TESTS as skin } from './skin';

export type { SelfTest };
/** Hand-worked numbers every formula must reproduce; run by scripts/check-content.ts before each build. */
export const SELF_TESTS: SelfTest[] = [...engines, ...engines2, ...critical, ...immune, ...infection, ...tox, ...skin];
