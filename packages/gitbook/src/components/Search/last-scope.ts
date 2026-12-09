import { SEARCH_SCOPES, type SearchScope } from './useSearch';
import { getLocalStorageItem, setLocalStorageItem } from '@/lib/browser';

type LastSearchScope = {
    scope: SearchScope;
    section: string | null;
    variant: string | null;
    lang: string | null;
};

function getStorageKey(siteId: string) {
    return `@gitbook/searchScope:${siteId}`;
}

function isSearchScope(value: unknown): value is SearchScope {
    return (SEARCH_SCOPES as readonly unknown[]).includes(value);
}

/** Whether a scope was picked, as opposed to the default one that the URL leaves out. */
export function isCustomSearchScope(value: {
    scope: SearchScope;
    section?: string | null;
    variant?: string | null;
    lang?: string | null;
}): boolean {
    return (
        value.scope !== 'default' ||
        Boolean(value.section) ||
        Boolean(value.variant) ||
        Boolean(value.lang)
    );
}

/**
 * The search scope last set on the site, restored when the search is reopened on another page.
 */
export function getLastSearchScope(siteId: string): LastSearchScope | null {
    const value = getLocalStorageItem<Partial<LastSearchScope> | null>(getStorageKey(siteId), null);
    if (!value || !isSearchScope(value.scope)) {
        return null;
    }
    return {
        scope: value.scope,
        section: typeof value.section === 'string' ? value.section : null,
        variant: typeof value.variant === 'string' ? value.variant : null,
        lang: typeof value.lang === 'string' ? value.lang : null,
    };
}

export function setLastSearchScope(siteId: string, value: LastSearchScope): void {
    setLocalStorageItem(getStorageKey(siteId), value);
}
