'use client';

import React from 'react';

import { setLastSearchScope } from './last-scope';
import { type SearchFilters, normalizeSearchFilters } from './search-filters';
import type { SearchSectionItem } from './search-props';
import { useSearchState, useSetSearchState } from './useSearch';
import { useCurrentContent } from '@/components/hooks';

/** What the full-screen search's filters check, from the URL, against the sections they cover. */
export function useSearchFilters(sections: SearchSectionItem[]): SearchFilters {
    const state = useSearchState();
    const checkedSections = state?.sections;
    const variants = state?.variants;
    const langs = state?.langs;

    return React.useMemo(
        () =>
            normalizeSearchFilters({
                filters: {
                    sections: checkedSections ?? [],
                    variants: variants ?? [],
                    langs: langs ?? [],
                },
                sections,
            }),
        [sections, checkedSections, variants, langs]
    );
}

/** Set what the filters check, and remember it for the next searches on the site. */
export function useSetSearchFilters() {
    const { siteId } = useCurrentContent();
    const setSearchState = useSetSearchState();

    return (filters: SearchFilters) => {
        // The filters replace any scope from the URL, such as `?scope=current`.
        const value = { scope: 'default' as const, section: null, ...filters };
        setLastSearchScope(siteId, value);
        setSearchState((prev) => (prev ? { ...prev, ...value } : null));
    };
}
