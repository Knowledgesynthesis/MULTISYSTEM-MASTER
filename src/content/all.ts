import type { Domain } from './types';
import { DOMAIN as critical } from './domains/critical';
import { DOMAIN as immune } from './domains/immune';
import { DOMAIN as infection } from './domains/infection';
import { DOMAIN as tox } from './domains/tox';
import { DOMAIN as skin } from './domains/skin';
import { CORE_SOURCES } from './coreSources';

export const DOMAINS: Domain[] = [critical, immune, infection, tox, skin];
export const ALL_SOURCES = [...CORE_SOURCES, ...DOMAINS.flatMap((d) => d.sources)];
