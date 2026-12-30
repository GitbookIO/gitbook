import type { CacheEntryType, CacheValue } from '@opennextjs/aws/types/overrides.js';

const MAX_REGIONAL_PAGE_CODE_UNITS = 512 * 1024;

// The OpenNext patch calls this before serializing regional writes. Recheck writes and read-through fills on upgrade.
export function shouldCacheRegionally(value: CacheValue<CacheEntryType>): boolean {
    if (!('type' in value) || value.type !== 'app') {
        return true;
    }

    return (value.html?.length ?? 0) + (value.rsc?.length ?? 0) <= MAX_REGIONAL_PAGE_CODE_UNITS;
}
