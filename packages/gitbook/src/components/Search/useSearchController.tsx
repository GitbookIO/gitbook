'use client';

import { useRouter } from 'next/navigation';
import React from 'react';

import { useAI } from '../AI';
import { useTrackEvent } from '../Insights';
import { useIntegrationsLoaded } from '../Integrations';
import { useBodyLoaded } from '../primitives';
import {
    clearLastSearchQuery,
    getLastSearchQuery,
    setLastSearchQuery,
    useLastSearchQuery,
} from './last-query';
import { getLastSearchScope, isCustomSearchScope, setLastSearchScope } from './last-scope';
import { addRecentSearchQuery } from './recent-queries';
import {
    findSearchSectionItem,
    getSearchSectionItemSiteSpaceIds,
    type SearchBaseProps,
} from './search-props';
import { getSearchLanguageSiteSpaceIds, getSearchVariantFilter } from './search-variants';
import type { SearchResultsRef } from './SearchResults';
import {
    type SearchState,
    useCloseSearchEntry,
    useSearchState,
    useSetSearchState,
} from './useSearch';
import { useSearchResults } from './useSearchResults';
import { useSearchResultsCursor } from './useSearchResultsCursor';
import { useCurrentContent } from '@/components/hooks';
import { isComposingKeyEvent } from '@/lib/keyboard';
import { getLocalizedTitle } from '@/lib/sites';

function useInitialAskBootstrap(props: {
    asEmbeddable?: boolean;
    assistants: ReturnType<typeof useAI>['assistants'];
    initialAsk: string | null;
    isLoaded: boolean;
}) {
    const { asEmbeddable, assistants, initialAsk, isLoaded } = props;
    const hasBootstrappedRef = React.useRef(false);

    React.useEffect(() => {
        if (asEmbeddable) return;
        if (hasBootstrappedRef.current) return;
        if (assistants.length === 0) return;
        if (!isLoaded) return;

        // Mark bootstrap as done once assistants and the body are ready, even if
        // there is no initial ask. Subsequent `ask` changes come from user
        // interactions (e.g. clicking "Ask with …" in the search bar, which also
        // calls `assistant.open` directly) and must not re-trigger this effect.
        hasBootstrappedRef.current = true;

        if (initialAsk !== null) {
            // For simplicity we're only triggering the first assistant.
            assistants[0]?.open(initialAsk || undefined);
        }
    }, [asEmbeddable, assistants, initialAsk, isLoaded]);
}

function useFilteredSiteSpaceIds(props: {
    siteSpaces: SearchBaseProps['siteSpaces'];
    language: string | null | undefined;
}) {
    const { siteSpaces, language } = props;

    return React.useMemo(
        () =>
            siteSpaces.reduce((acc: string[], siteSpace) => {
                if (
                    !language ||
                    !siteSpace.space.language ||
                    siteSpace.space.language === language
                ) {
                    acc.push(siteSpace.id);
                }

                return acc;
            }, []),
        [siteSpaces, language]
    );
}

/**
 * Scope of a search being opened: the one in the URL, else the last one set on the site.
 */
function getOpeningScope(prev: SearchState | null, siteId: string) {
    if (prev && isCustomSearchScope(prev)) {
        return {
            scope: prev.scope,
            section: prev.section ?? null,
            variant: prev.variant ?? null,
            lang: prev.lang ?? null,
        };
    }
    return (
        getLastSearchScope(siteId) ?? {
            scope: 'default' as const,
            section: null,
            variant: null,
            lang: null,
        }
    );
}

/**
 * Remember a scope from the URL (e.g. `?scope=current`) for the next searches on the site.
 */
function useSaveURLSearchScope(state: SearchState | null, siteId: string) {
    const scope = state?.scope;
    const section = state?.section ?? null;
    const variant = state?.variant ?? null;
    const lang = state?.lang ?? null;
    React.useEffect(() => {
        const value = { section, variant, lang };
        if (scope && isCustomSearchScope({ scope, ...value })) {
            setLastSearchScope(siteId, { scope, ...value });
        }
    }, [siteId, scope, section, variant, lang]);
}

/** Edits that complete a query rather than continue typing it. */
const COMPLETING_INPUT_TYPES = new Set([
    'insertFromPaste',
    'insertFromDrop',
    'insertReplacementText',
    'insertFromYank',
    'insertFromComposition',
]);

/**
 * Read the intent of each edit from the native input event: completed edits are sent without the
 * idle delay and a typed word boundary sends the words so far. IME composition text is searched
 * like typing; committing it sends at once.
 */
function useSearchInputIntent() {
    const immediateQueryRef = React.useRef<string | null>(null);
    const flushRef = React.useRef<() => void>(() => {});

    const consumeImmediate = React.useCallback((query: string) => {
        const immediate = immediateQueryRef.current === query;
        immediateQueryRef.current = null;
        return immediate;
    }, []);

    const onInput = React.useCallback((event: React.FormEvent<HTMLInputElement>) => {
        const native = event.nativeEvent as InputEvent;
        if (native.isComposing) {
            return;
        }
        const query = event.currentTarget.value.trim();
        if (COMPLETING_INPUT_TYPES.has(native.inputType)) {
            immediateQueryRef.current = query;
        } else if (
            native.inputType === 'insertText' &&
            native.data &&
            /^\s+$/.test(native.data) &&
            query
        ) {
            // A typed space leaves the trimmed query unchanged, so send the pending words now.
            flushRef.current();
        }
    }, []);

    const onCompositionEnd = React.useCallback(
        (event: React.CompositionEvent<HTMLInputElement>) => {
            // The committed text is usually already the query, so send its pending request now.
            immediateQueryRef.current = event.currentTarget.value.trim();
            flushRef.current();
        },
        []
    );

    return {
        consumeImmediate,
        flushRef,
        inputHandlers: { onInput, onCompositionEnd },
    };
}

function useSearchKeyboardNavigation(props: {
    query: string;
    results: ReturnType<typeof useSearchResults>['results'];
    fetching: boolean;
    error: boolean;
    isOpen: boolean;
    requestKey: string;
    flush: () => void;
    resultsRef: React.RefObject<SearchResultsRef | null>;
    askCount: number;
    askFirst: boolean;
    onAskSelect: (index: number) => void;
}) {
    const {
        query,
        results,
        fetching,
        error,
        isOpen,
        requestKey,
        flush,
        resultsRef,
        askCount,
        askFirst,
        onAskSelect,
    } = props;
    // Enter pressed before the answer arrived: open the top result of this exact query and scope,
    // or Ask when that answer is empty. Closing the search cancels it.
    const pendingOpenRef = React.useRef<string | null>(null);
    const {
        cursor,
        setCursor,
        moveBy: moveCursorBy,
    } = useSearchResultsCursor({
        query,
        fetching,
        resultCount: results.length,
        totalCount: results.length + askCount,
        askFirst,
    });

    const onInputKeyDown = React.useCallback(
        (event: React.KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'ArrowUp') {
                event.preventDefault();
                pendingOpenRef.current = null;
                moveCursorBy(-1);
            } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                pendingOpenRef.current = null;
                moveCursorBy(1);
            } else if (event.key === 'Enter' && !isComposingKeyEvent(event)) {
                event.preventDefault();
                if (cursor !== null && cursor >= results.length) {
                    onAskSelect(cursor - results.length);
                    return;
                }

                if (resultsRef.current?.select()) {
                    return;
                }

                if (query && fetching) {
                    pendingOpenRef.current = requestKey;
                    flush();
                }
            }
        },
        [
            moveCursorBy,
            cursor,
            results.length,
            onAskSelect,
            resultsRef,
            query,
            fetching,
            requestKey,
            flush,
        ]
    );

    React.useEffect(() => {
        const pending = pendingOpenRef.current;
        if (pending === null) {
            return;
        }
        if (!isOpen || pending !== requestKey) {
            pendingOpenRef.current = null;
            return;
        }
        if (fetching) {
            return;
        }
        pendingOpenRef.current = null;
        if (results.length > 0) {
            resultsRef.current?.selectFirst();
        } else if (!error && askCount > 0) {
            onAskSelect(0);
        }
    }, [isOpen, requestKey, fetching, error, results, resultsRef, askCount, onAskSelect]);

    return {
        cursor,
        setCursor,
        onInputKeyDown,
    };
}

export function useSearchController(
    props: SearchBaseProps,
    options: {
        restoreLastQueryOnMount?: boolean;
        /** False for a container the current viewport hides, so only the shown one sends searches. */
        requestsEnabled?: boolean;
    } = {}
) {
    const {
        asEmbeddable,
        siteSpace,
        section,
        sections,
        withVariants,
        withSiteVariants,
        withSections,
        onNonDefaultVersion,
        siteSpaces,
        searchURL,
        withFullScreen,
        variants,
    } = props;

    const { assistants, config } = useAI();
    const state = useSearchState();
    const setSearchState = useSetSearchState();
    const closeSearchEntry = useCloseSearchEntry();
    const router = useRouter();
    const trackEvent = useTrackEvent();
    const resultsRef = React.useRef<SearchResultsRef>(null);
    const isLoaded = useBodyLoaded();
    const integrationsLoaded = useIntegrationsLoaded();
    const { siteId } = useCurrentContent();
    useSaveURLSearchScope(state, siteId);

    const restoredLastQueryForSiteSpaceRef = React.useRef<string | null>(null);
    React.useEffect(() => {
        if (
            !options.restoreLastQueryOnMount ||
            restoredLastQueryForSiteSpaceRef.current === siteSpace.id
        ) {
            return;
        }

        restoredLastQueryForSiteSpaceRef.current = siteSpace.id;
        const restoredQuery = getLastSearchQuery(siteSpace.id);
        if (!restoredQuery) {
            return;
        }

        void setSearchState(
            (prev) =>
                prev ?? {
                    ask: null,
                    query: restoredQuery,
                    ...getOpeningScope(null, siteId),
                    open: true,
                }
        );
    }, [options.restoreLastQueryOnMount, setSearchState, siteSpace.id, siteId]);

    const withAI = assistants.length > 0;
    const withSearchAI = assistants.filter((assistant) => assistant.mode === 'search').length > 0;
    // Integration assistants register on window load, so wait for it before treating `ask` as a search query.
    const askIsSearchQuery = withSearchAI || (!withAI && integrationsLoaded);

    // Handle initial ask state on page load, once assistants are ready.
    // `ask=` should still bootstrap the assistant on the docs site, so we must
    // distinguish between `null` (no ask param) and an empty string.
    const initialAsk = state?.ask ?? null;
    useInitialAskBootstrap({ asEmbeddable, assistants, initialAsk, isLoaded });

    const onClose = React.useCallback(
        async (to?: string) => {
            const goingBack = to ? null : closeSearchEntry();
            if (goingBack) {
                if (goingBack.query !== null) {
                    setLastSearchQuery(siteSpace.id, goingBack.query);
                }
                return goingBack.closed;
            }

            await setSearchState((prev) => {
                if (!prev) return null;

                if (prev.query !== null) {
                    setLastSearchQuery(siteSpace.id, prev.query);
                }

                return { ...prev, open: false, query: null };
            });

            if (to) {
                router.push(to);
            }
        },
        [setSearchState, router, siteSpace.id, closeSearchEntry]
    );

    const onOpen = React.useCallback(() => {
        if (state?.open) {
            return;
        }
        setSearchState(
            (prev) => {
                const query =
                    prev?.query ??
                    getLastSearchQuery(siteSpace.id) ??
                    (askIsSearchQuery ? prev?.ask : null) ??
                    '';

                return {
                    ask: withAI ? (prev?.ask ?? null) : null,
                    ...getOpeningScope(prev, siteId),
                    query,
                    open: true,
                };
            },
            // The full-screen search is a view of its own: Back closes it.
            { history: withFullScreen ? 'push' : 'replace' }
        );

        trackEvent({
            type: 'search_open',
        });
    }, [
        state?.open,
        setSearchState,
        siteSpace.id,
        siteId,
        trackEvent,
        withAI,
        askIsSearchQuery,
        withFullScreen,
    ]);

    const setQuery = React.useCallback(
        (value: string) => {
            setSearchState(
                (prev) => ({
                    ask: withAI && !withSearchAI ? (prev?.ask ?? null) : null,
                    query: value,
                    // Typing in a closed search (e.g. the embed) opens it.
                    ...(prev?.open ? { scope: prev.scope } : getOpeningScope(prev, siteId)),
                    open: true,
                }),
                // Typing in the header input opens the full-screen search, as `onOpen` does.
                { history: withFullScreen && !state?.open ? 'push' : 'replace' }
            );
        },
        [setSearchState, siteId, withAI, withSearchAI, withFullScreen, state?.open]
    );

    const lastSearchQuery = useLastSearchQuery(siteSpace.id);
    const normalizedQuery = (state?.query ?? lastSearchQuery ?? '').trim();
    const normalizedAsk = state?.ask?.trim() ?? '';
    const showAsk = withSearchAI && normalizedAsk.length > 0;

    // If searching all variants of the current section (the "extended" scope),
    // filter by language if the language is set for both the current and the target site space.
    const siteSpaceIds = useFilteredSiteSpaceIds({
        siteSpaces,
        language: siteSpace.space.language,
    });
    const scope = state?.scope ?? 'default';
    const pickedSection = state?.section ?? null;
    const pickedVariant = state?.variant ?? null;
    const pickedLang = state?.lang ?? null;
    const selectedSectionSiteSpaceIds = React.useMemo(() => {
        const picked = getSearchVariantFilter({
            state: { scope, section: pickedSection, variant: pickedVariant, lang: pickedLang },
            siteSpaceId: siteSpace.id,
            section,
            sections,
            variants,
        })?.siteSpaceIds;
        if (picked) {
            return picked;
        }
        const item = pickedSection ? findSearchSectionItem(sections, pickedSection) : undefined;
        // A language picked for every section, or a group's: each section in it, if translated.
        if (
            pickedLang &&
            withSections &&
            (item ? item.object === 'site-section-group' : scope === 'default')
        ) {
            return getSearchLanguageSiteSpaceIds(item ? [item] : sections, pickedLang);
        }
        return item ? getSearchSectionItemSiteSpaceIds(item) : undefined;
    }, [
        scope,
        pickedSection,
        pickedVariant,
        pickedLang,
        siteSpace.id,
        section,
        sections,
        variants,
        withSections,
    ]);

    const { consumeImmediate, flushRef, inputHandlers } = useSearchInputIntent();
    const { results, resultsQuery, fetching, error, requestKey, flush, abort } = useSearchResults({
        asEmbeddable,
        disabled: options.requestsEnabled === false || showAsk || !(normalizedQuery || withAI),
        retainPreviousResults: Boolean(state?.open),
        query: normalizedQuery,
        siteSpaceId: siteSpace.id,
        siteSpaceIds,
        selectedSectionSiteSpaceIds,
        scope,
        suggestions: config.suggestions,
        searchURL,
        withSections,
        consumeImmediate,
    });
    flushRef.current = flush;

    const searchValue =
        state?.query ?? (askIsSearchQuery ? state?.ask : null) ?? lastSearchQuery ?? '';
    const searchResultsId = `search-results-${React.useId()}`;

    // Only clears the remembered last query and stops any in-flight fetch — it must
    // NOT touch searchState here. Navigable results dismiss the popover for free via
    // their own <Link> navigation; racing that with a searchState/URL update in the
    // same click caused a Next.js App Router transition conflict (RND-11972 regression).
    const onResultSelect = React.useCallback(() => {
        clearLastSearchQuery(siteSpace.id);
        abort();
    }, [abort, siteSpace.id]);

    const askInAssistant = React.useCallback(
        async (assistantIndex = 0) => {
            const assistant = assistants[assistantIndex];
            if (!assistant || !normalizedQuery) {
                return;
            }

            if (assistant.mode === 'search') {
                addRecentSearchQuery(siteSpace.id, normalizedQuery, 'ask');
            }

            abort();
            await setSearchState({
                ask: normalizedQuery,
                query: null,
                scope: state?.scope ?? 'default',
                open: assistant.mode === 'search',
            });
            assistant.open(normalizedQuery);
        },
        [abort, assistants, normalizedQuery, setSearchState, siteSpace.id, state?.scope]
    );

    const askCount = normalizedQuery && !showAsk ? assistants.length : 0;

    const { cursor, setCursor, onInputKeyDown } = useSearchKeyboardNavigation({
        query: normalizedQuery,
        results,
        fetching,
        error,
        // A container that hides on this viewport drops its pending Enter.
        isOpen: Boolean(state?.open) && options.requestsEnabled !== false,
        requestKey,
        flush,
        resultsRef,
        askCount,
        // The full-screen search shows the Ask rows above the results.
        askFirst: withFullScreen,
        onAskSelect: askInAssistant,
    });

    // Stable across cursor moves, so the full-screen search's tabs don't re-render on each one.
    const scopeControl = React.useMemo(
        () => ({
            section,
            sections,
            spaceTitle: getLocalizedTitle(siteSpace, siteSpace.space.language),
            siteSpaceId: siteSpace.id,
            variants,
            withVariants,
            withSiteVariants,
            withSections,
            onNonDefaultVersion,
        }),
        [
            section,
            sections,
            siteSpace,
            variants,
            withVariants,
            withSiteVariants,
            withSections,
            onNonDefaultVersion,
        ]
    );

    return {
        assistants,
        askQuery: normalizedAsk,
        askCount,
        askInAssistant,
        cursor,
        error,
        fetching,
        abort,
        open: onOpen,
        close: onClose,
        onResultSelect,
        onResultHover: setCursor,
        query: normalizedQuery,
        results,
        resultsId: searchResultsId,
        resultsQuery,
        resultsRef,
        searchValue,
        setQuery,
        state,
        onInputKeyDown,
        inputHandlers,
        showAsk,
        withAI,
        withSearchAI,
        scopeControl,
    };
}
