'use client';

import { type Values, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import React from 'react';

import type { LinkProps } from '../primitives';
import { getLastSearchScope, isCustomSearchScope, setLastSearchScope } from './last-scope';
import { type SearchPassStore, createSearchPassStore } from './search-pass-store';
import { createSearchPrewarmer } from './search-prewarm';
import { useSearchPrewarm } from './useSearchPrewarm';
import type { DirectSearchProps } from '@/lib/search-results';

export type SearchScope =
    /** Search the current section's variant + matched/default variant for other sections */
    | 'default'
    /** Search all variants of the current section */
    | 'extended'
    /** Search only the current section's current variant */
    | 'current';

export interface SearchState {
    // URL-backed state
    query: string | null;
    ask: string | null;
    scope: SearchScope;
    /** A section selected independently from the page currently being viewed. */
    section?: string | null;

    // Local UI state
    open: boolean;
}

// KeyMap needs to be statically defined to avoid `setRawState` being redefined on every render.
const keyMap = {
    q: parseAsString,
    ask: parseAsString,
    scope: parseAsStringLiteral(['default', 'extended', 'current']).withDefault('default'),
    section: parseAsString,
};

export type UpdateSearchState = (
    update: React.SetStateAction<SearchState | null>
) => Promise<URLSearchParams>;

/** Without a `section`, the selected section is kept. */
export type SetSearchScope = (scope: SearchScope, section?: string | null) => void;

const SetSearchStateContext = React.createContext<UpdateSearchState | undefined>(undefined);
const SetSearchScopeContext = React.createContext<SetSearchScope | undefined>(undefined);
const SearchStateContext = React.createContext<SearchState | null | undefined>(undefined);
const SearchPassContext = React.createContext<SearchPassStore | null>(null);

/**
 * Normalize the raw state to handle legacy formats.
 */
function normalizeRawState(values: Values<typeof keyMap>) {
    // Convert legacy format: q=query&ask=true -> ask=query&q=null
    if (values.ask === 'true' && values.q) {
        return { ...values, q: null, ask: values.q };
    }
    return values;
}

export function shouldKeepSearchState(
    values: Pick<Values<typeof keyMap>, 'q' | 'ask' | 'scope'>
): boolean {
    return values.q !== null || values.ask !== null || values.scope !== 'default';
}

export function SearchContextProvider(
    props: React.PropsWithChildren<{
        siteId: string;
        prewarmURL: string;
        directSearch?: DirectSearchProps;
    }>
): React.ReactElement {
    const { children, siteId, prewarmURL, directSearch } = props;

    // URL-backed state
    const [rawState, setRawState] = useQueryStates(keyMap, {
        history: 'replace',
    });

    // Local UI state for the popover open/close (not in URL)
    const [open, setIsOpen] = React.useState(() => normalizeRawState(rawState).q !== null);

    const state = React.useMemo<SearchState | null>(() => {
        const normalized = normalizeRawState(rawState);
        if (!shouldKeepSearchState(normalized)) {
            return null;
        }
        return {
            query: normalized.q,
            ask: normalized.ask,
            scope: normalized.scope,
            section: normalized.section,
            open,
        };
    }, [rawState, open]);

    useSearchPrewarm(Boolean(state?.open), prewarmURL);

    const searchPass = React.useMemo(() => createSearchPassStore(directSearch), [directSearch]);
    const passRequester = React.useMemo(() => createSearchPrewarmer(false), []);
    React.useEffect(() => {
        passRequester.update(Boolean(state?.open), searchPass.requestPass);
    }, [state?.open, searchPass, passRequester]);

    const stateRef = React.useRef(state);
    React.useLayoutEffect(() => {
        stateRef.current = state;
    }, [state]);

    // Remember a scope from the URL (e.g. `?scope=current`) for when the search is reopened on another page.
    const scope = state?.scope;
    const section = state?.section ?? null;
    React.useEffect(() => {
        if (scope && isCustomSearchScope({ scope, section })) {
            setLastSearchScope(siteId, { scope, section });
        }
    }, [siteId, scope, section]);

    const setState = React.useCallback<
        (update: React.SetStateAction<SearchState | null>) => Promise<URLSearchParams>
    >(
        (update) => {
            const prev = stateRef.current;
            if (typeof update === 'function') {
                update = update(prev);
            }

            if (update === null) {
                setIsOpen(false);
                return setRawState({ q: null, ask: null, scope: 'default', section: null });
            }

            let nextScope = {
                scope: update.scope,
                section: update.section === undefined ? (prev?.section ?? null) : update.section,
            };
            // Reopening the search without a scope in the URL restores the last one.
            if (update.open && !prev?.open && !isCustomSearchScope(nextScope)) {
                nextScope = getLastSearchScope(siteId) ?? nextScope;
            }

            setIsOpen(update.open);
            return setRawState({
                q: update.query,
                ask: update.ask,
                scope: nextScope.scope,
                section: nextScope.section,
            });
        },
        [setRawState, siteId]
    );

    // The effect above can't tell a picked default scope from no scope, so picks are remembered here.
    const setScope = React.useCallback<SetSearchScope>(
        (scope, section = stateRef.current?.section ?? null) => {
            setLastSearchScope(siteId, { scope, section });
            void setState((prev) => (prev ? { ...prev, scope, section } : null));
        },
        [setState, siteId]
    );

    return (
        <SearchStateContext.Provider value={state}>
            <SetSearchStateContext.Provider value={setState}>
                <SetSearchScopeContext.Provider value={setScope}>
                    <SearchPassContext.Provider value={searchPass}>
                        {children}
                    </SearchPassContext.Provider>
                </SetSearchScopeContext.Provider>
            </SetSearchStateContext.Provider>
        </SearchStateContext.Provider>
    );
}

export function useSearchPass() {
    return React.useContext(SearchPassContext);
}

export function useSetSearchState() {
    const setState = React.useContext(SetSearchStateContext);
    if (setState === undefined) {
        throw new Error('useSetSearchState must be used within SearchContextProvider');
    }
    return setState;
}

/**
 * Set the scope picked in the search, remembered for the next searches on the site.
 */
export function useSetSearchScope() {
    const setScope = React.useContext(SetSearchScopeContext);
    if (setScope === undefined) {
        throw new Error('useSetSearchScope must be used within SearchContextProvider');
    }
    return setScope;
}

export function useSearchState() {
    const state = React.useContext(SearchStateContext);
    if (state === undefined) {
        throw new Error('useSearchState must be used within SearchContextProvider');
    }
    return state;
}

/**
 * Hook to create a link to a search query.
 */
export function useSearchLink(): (
    params: Partial<SearchState>,
    callback?: () => void
) => LinkProps {
    const setSearchState = useSetSearchState();

    return React.useCallback(
        (params, callback) => {
            const searchParams = new URLSearchParams();
            params.query ? searchParams.set('q', params.query) : searchParams.delete('q');
            params.ask ? searchParams.set('ask', params.ask) : searchParams.delete('ask');
            params.scope ? searchParams.set('scope', params.scope) : searchParams.delete('scope');
            params.section
                ? searchParams.set('section', params.section)
                : searchParams.delete('section');
            return {
                href: `?${searchParams.toString()}`,
                prefetch: false,
                onClick: async (event) => {
                    event.preventDefault();
                    await setSearchState((prev) => ({
                        ...prev,
                        query: params.query !== undefined ? params.query : null,
                        ask: params.ask !== undefined ? params.ask : null,
                        scope: params.scope !== undefined ? params.scope : 'default',
                        section: params.section,
                        open: params.open !== undefined ? params.open : false,
                    }));
                    callback?.();
                },
            };
        },
        [setSearchState]
    );
}
