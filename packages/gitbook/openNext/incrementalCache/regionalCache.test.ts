import type {
    CacheEntryType,
    CacheValue,
    IncrementalCache,
    TagCacheResult,
    WithLastModified,
} from '@opennextjs/aws/types/overrides.js';
import { withRegionalCache } from '@opennextjs/cloudflare/overrides/incremental-cache/regional-cache';
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { AsyncLocalStorage } from 'node:async_hooks';

import { shouldCacheRegionally } from './regionalCache';

const PAGE_KEY = 'page';
const APP_PAGE_AT_LIMIT = {
    type: 'app',
    html: 'h'.repeat(256 * 1024),
    rsc: 'r'.repeat(256 * 1024),
} satisfies CacheValue<'cache'>;
const OVERSIZED_APP_PAGE = { ...APP_PAGE_AT_LIMIT, rsc: `${APP_PAGE_AT_LIMIT.rsc}r` };
const SMALL_APP_PAGE = { type: 'app', html: '<p>new page</p>' } satisfies CacheValue<'cache'>;
const FRESH: TagCacheResult = {
    hasBeenRevalidated: false,
    isStaleFromTag: false,
    isStaleFromTime: false,
};

describe('OpenNext regional cache admission', () => {
    let fixture: ReturnType<typeof createFixture>;

    beforeEach(() => {
        fixture = createFixture();
    });

    afterEach(async () => {
        try {
            await Promise.all(fixture.backgroundWork);
        } finally {
            fixture.restoreGlobals();
        }
    });

    it('admits App pages at the size limit and preserves regional caching for other types', async () => {
        const { cache, regionalEntries } = fixture;
        await cache.set(PAGE_KEY, APP_PAGE_AT_LIMIT);
        expect(regionalEntries.size).toBe(1);

        await cache.set('large-route', { type: 'route', body: 'x'.repeat(600 * 1024) });
        expect(regionalEntries.size).toBe(2);
    });

    it('evicts a regional entry when its replacement is oversized and admits a later small replacement', async () => {
        const { cache, regionalEntries, storedEntries } = fixture;

        await cache.set(PAGE_KEY, SMALL_APP_PAGE);
        expect(regionalEntries.size).toBe(1);

        await cache.set(PAGE_KEY, OVERSIZED_APP_PAGE);
        expect(storedEntries.get(PAGE_KEY)?.value).toBe(OVERSIZED_APP_PAGE);
        expect(regionalEntries.size).toBe(0);

        await cache.set(PAGE_KEY, SMALL_APP_PAGE);
        expect(storedEntries.get(PAGE_KEY)?.value).toBe(SMALL_APP_PAGE);
        expect(regionalEntries.size).toBe(1);
    });

    it('returns an oversized entry from the backing store and forwards its verdict without backfilling', async () => {
        const { cache, regionalEntries, storedEntries, als, backgroundWork } = fixture;
        const onTagCacheResult = mock(async (_result: TagCacheResult) => {});
        storedEntries.set(PAGE_KEY, {
            value: OVERSIZED_APP_PAGE,
            lastModified: 1,
            onTagCacheResult,
        });

        const entry = await als.run(true, () => cache.get(PAGE_KEY));
        expect(entry?.value).toBe(OVERSIZED_APP_PAGE);
        await entry?.onTagCacheResult?.(FRESH);
        await Promise.all(backgroundWork);

        expect(onTagCacheResult).toHaveBeenCalledWith(FRESH);
        expect(regionalEntries.size).toBe(0);
    });

    it('keeps a newer regional entry when an earlier oversized read is validated', async () => {
        const { cache, regionalEntries, storedEntries, als, backgroundWork } = fixture;
        storedEntries.set(PAGE_KEY, { value: OVERSIZED_APP_PAGE, lastModified: 1 });
        const oldEntry = await als.run(true, () => cache.get(PAGE_KEY));
        expect(oldEntry?.value).toBe(OVERSIZED_APP_PAGE);

        await cache.set(PAGE_KEY, SMALL_APP_PAGE);
        await oldEntry?.onTagCacheResult?.(FRESH);
        await Promise.all(backgroundWork);

        expect(regionalEntries.size).toBe(1);
        expect((await cache.get(PAGE_KEY))?.value).toEqual(SMALL_APP_PAGE);
    });

    it('backfills a small entry after the backing store read has been validated', async () => {
        const { cache, regionalEntries, storedEntries, als, backgroundWork } = fixture;
        storedEntries.set(PAGE_KEY, { value: SMALL_APP_PAGE, lastModified: 1 });

        const entry = await als.run(true, () => cache.get(PAGE_KEY));
        expect(regionalEntries.size).toBe(0);
        await entry?.onTagCacheResult?.(FRESH);
        await Promise.all(backgroundWork);

        expect(regionalEntries.size).toBe(1);
    });
});

function createFixture() {
    const storedEntries = new Map<string, WithLastModified<CacheValue<CacheEntryType>>>();
    const store: IncrementalCache = {
        name: 'test-store',
        async get<CacheType extends CacheEntryType = 'cache'>(key: string) {
            return (storedEntries.get(key) as WithLastModified<CacheValue<CacheType>>) ?? null;
        },
        async set(key, value) {
            storedEntries.set(key, { value, lastModified: Date.now() });
        },
        async delete(key) {
            storedEntries.delete(key);
        },
    };

    const regionalEntries = new Map<string, Response>();
    const regionalCache = {
        async match(key: string) {
            return regionalEntries.get(key)?.clone();
        },
        async put(key: string, entry: Response) {
            regionalEntries.set(key, entry);
        },
        async delete(key: string) {
            return regionalEntries.delete(key);
        },
    };
    const backgroundWork: Promise<unknown>[] = [];
    const als = new AsyncLocalStorage<boolean>();
    const restoreGlobals = [
        replaceGlobal('caches', { open: async () => regionalCache }),
        replaceGlobal('__openNextAls', als),
        replaceGlobal(Symbol.for('__cloudflare-context__'), {
            ctx: {
                waitUntil(promise: Promise<unknown>) {
                    backgroundWork.push(promise);
                },
            },
        }),
    ];

    return {
        cache: withRegionalCache(store, {
            mode: 'long-lived',
            bypassTagCacheOnCacheHit: false,
            shouldLazilyUpdateOnCacheHit: false,
            shouldCache: shouldCacheRegionally,
        }),
        storedEntries,
        regionalEntries,
        als,
        backgroundWork,
        restoreGlobals() {
            for (const restore of restoreGlobals) {
                restore();
            }
        },
    };
}

function replaceGlobal(key: string | symbol, value: unknown) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    return () => {
        if (descriptor) {
            Object.defineProperty(globalThis, key, descriptor);
        } else {
            Reflect.deleteProperty(globalThis, key);
        }
    };
}
