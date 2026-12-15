'use client';

import {
    type Values,
    parseAsArrayOf,
    parseAsString,
    parseAsStringLiteral,
    useQueryStates,
} from 'nuqs';
import React from 'react';

import type { LinkProps } from '../primitives';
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

export const SEARCH_SCOPES = ['default', 'extended', 'current'] as const satisfies SearchScope[];

export interface SearchState {
    // URL-backed state
    query: string | null;
    ask: string | null;
    scope: SearchScope;
    /** A section or section group selected independently from the page currently being viewed. */
    section?: string | null;
    /** Sections checked in the full-screen search's filters. */
    sections?: string[] | null;
    /** Variants of the versions checked in the full-screen search's filters. */
    variants?: string[] | null;
    /** Languages checked in the full-screen search's filters. */
    langs?: string[] | null;

    // Local UI state
    open: boolean;
}

// KeyMap needs to be statically defined to avoid `setRawState` being redefined on every render.
const keyMap = {
    q: parseAsString,
    ask: parseAsString,
    scope: parseAsStringLiteral(SEARCH_SCOPES).withDefault('default'),
    section: parseAsString,
    sections: parseAsArrayOf(parseAsString),
    variants: parseAsArrayOf(parseAsString),
    langs: parseAsArrayOf(parseAsString),
};

export type UpdateSearchState = (
    update: React.SetStateAction<SearchState | null>,
    /** `push` adds a history entry, so Back undoes the update. */
    options?: { history?: 'push' | 'replace' }
) => Promise<URLSearchParams>;

/**
 * Close the search by going back off the history entry its opening pushed. Null when it pushed none.
 */
type CloseSearchEntry = () => { query: string | null; closed: Promise<void> } | null;

const SetSearchStateContext = React.createContext<UpdateSearchState | undefined>(undefined);
const CloseSearchEntryContext = React.createContext<CloseSearchEntry>(() => null);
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
    props: React.PropsWithChildren<{ prewarmURL: string; directSearch?: DirectSearchProps }>
): React.ReactElement {
    const { children, prewarmURL, directSearch } = props;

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
            sections: normalized.sections,
            variants: normalized.variants,
            langs: normalized.langs,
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

    // The history entry an opening update pushed: Back off it closes the search, and closing the
    // search in place goes back off it rather than leaving a copy of the page in the history.
    const ownsEntryRef = React.useRef(false);
    const closingRef = React.useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
    React.useEffect(() => {
        const onPopState = () => {
            ownsEntryRef.current = false;
            // nuqs keeps values it wrote itself when the history moves, so hand it the popped ones:
            // Back closes the search and Forward reopens it, as loading the popped URL would.
            const values = readSearchParams(window.location.search);
            setIsOpen(normalizeRawState(values).q !== null);
            void setRawState(values);
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [setRawState]);
    React.useEffect(() => {
        if (!state?.open) {
            // Closed another way, such as by following a result.
            ownsEntryRef.current = false;
            closingRef.current?.resolve();
            closingRef.current = null;
        }
    }, [state?.open]);

    const closeEntry = React.useCallback<CloseSearchEntry>(() => {
        if (closingRef.current) {
            return { query: null, closed: closingRef.current.promise };
        }
        if (!ownsEntryRef.current) {
            return null;
        }
        let resolve = () => {};
        const promise = new Promise<void>((done) => {
            resolve = done;
        });
        closingRef.current = { promise, resolve };
        const query = stateRef.current?.query ?? null;
        window.history.back();
        return { query, closed: promise };
    }, []);

    const setState = React.useCallback<UpdateSearchState>(
        (update, options) => {
            if (typeof update === 'function') {
                update = update(stateRef.current);
            }
            if (options?.history === 'push') {
                ownsEntryRef.current = true;
            }

            if (update === null) {
                setIsOpen(false);
                return setRawState(
                    {
                        q: null,
                        ask: null,
                        scope: 'default',
                        section: null,
                        sections: null,
                        variants: null,
                        langs: null,
                    },
                    options
                );
            }

            setIsOpen(update.open);
            return setRawState(
                {
                    q: update.query,
                    ask: update.ask,
                    scope: update.scope,
                    section:
                        update.section === undefined
                            ? (stateRef.current?.section ?? null)
                            : update.section,
                    sections: keepIfUndefined({
                        value: update.sections,
                        previous: stateRef.current?.sections,
                    }),
                    variants: keepIfUndefined({
                        value: update.variants,
                        previous: stateRef.current?.variants,
                    }),
                    langs: keepIfUndefined({
                        value: update.langs,
                        previous: stateRef.current?.langs,
                    }),
                },
                options
            );
        },
        [setRawState]
    );

    return (
        <SearchStateContext.Provider value={state}>
            <SetSearchStateContext.Provider value={setState}>
                <CloseSearchEntryContext.Provider value={closeEntry}>
                    <SearchPassContext.Provider value={searchPass}>
                        {children}
                    </SearchPassContext.Provider>
                </CloseSearchEntryContext.Provider>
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

export function useCloseSearchEntry() {
    return React.useContext(CloseSearchEntryContext);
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

/** A list left out of an update keeps its value; an empty one leaves the URL. */
/** The search's values in a query string, parsed as `useQueryStates` parses the URL. */
function readSearchParams(search: string): Values<typeof keyMap> {
    const params = new URLSearchParams(search);
    const get = (key: keyof typeof keyMap) => params.get(key) ?? undefined;
    return {
        q: keyMap.q.parseServerSide(get('q')),
        ask: keyMap.ask.parseServerSide(get('ask')),
        scope: keyMap.scope.parseServerSide(get('scope')),
        section: keyMap.section.parseServerSide(get('section')),
        sections: keyMap.sections.parseServerSide(get('sections')),
        variants: keyMap.variants.parseServerSide(get('variants')),
        langs: keyMap.langs.parseServerSide(get('langs')),
    };
}

function keepIfUndefined(input: {
    value: string[] | null | undefined;
    previous: string[] | null | undefined;
}): string[] | null {
    const { value, previous } = input;
    const list = value === undefined ? previous : value;
    return list && list.length > 0 ? list : null;
}
