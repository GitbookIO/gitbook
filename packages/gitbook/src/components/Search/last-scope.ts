import { SEARCH_SCOPES, type SearchScope } from './useSearch';
import { getLocalStorageItem, setLocalStorageItem } from '@/lib/browser';

type LastSearchScope = {
    scope: SearchScope;
    section: string | null;
    /** Filters of the full-screen search, which the popover leaves out. */
    sections?: string[] | null;
    variants?: string[] | null;
    langs?: string[] | null;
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
    sections?: string[] | null;
    variants?: string[] | null;
    langs?: string[] | null;
}): boolean {
    return (
        value.scope !== 'default' ||
        Boolean(value.section) ||
        Boolean(value.sections?.length) ||
        Boolean(value.variants?.length) ||
        Boolean(value.langs?.length)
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
        sections: toStringList(value.sections),
        variants: toStringList(value.variants),
        langs: toStringList(value.langs),
    };
}

export function setLastSearchScope(siteId: string, value: LastSearchScope): void {
    setLocalStorageItem(getStorageKey(siteId), value);
}

function toStringList(value: unknown): string[] | null {
    return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null;
}
