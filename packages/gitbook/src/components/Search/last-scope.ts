import type { SearchScope } from './useSearch';
import { getLocalStorageItem, setLocalStorageItem } from '@/lib/browser';

export type LastSearchScope = {
    scope: SearchScope;
    section: string | null;
};

const SEARCH_SCOPES: readonly unknown[] = [
    'default',
    'extended',
    'current',
] satisfies SearchScope[];

function getStorageKey(siteId: string) {
    return `@gitbook/searchScope:${siteId}`;
}

/** Whether a scope was picked, as opposed to the default one that the URL leaves out. */
export function isCustomSearchScope(value: {
    scope: SearchScope;
    section?: string | null;
}): boolean {
    return value.scope !== 'default' || Boolean(value.section);
}

/**
 * The search scope last set on the site, restored when the search is reopened on another page.
 */
export function getLastSearchScope(siteId: string): LastSearchScope | null {
    const value = getLocalStorageItem<unknown>(getStorageKey(siteId), null);
    if (
        !value ||
        typeof value !== 'object' ||
        !('scope' in value) ||
        !SEARCH_SCOPES.includes(value.scope) ||
        !('section' in value) ||
        (value.section !== null && typeof value.section !== 'string')
    ) {
        return null;
    }

    return { scope: value.scope as SearchScope, section: value.section };
}

export function setLastSearchScope(siteId: string, value: LastSearchScope): void {
    setLocalStorageItem(getStorageKey(siteId), {
        scope: value.scope,
        section: value.section,
    });
}
