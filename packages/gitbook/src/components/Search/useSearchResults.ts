import { readStreamableValue } from 'ai/rsc';
import React from 'react';
import { assert } from 'ts-essentials';
import { useEventCallback } from 'usehooks-ts';

import { useTrackEvent } from '../Insights';
import {
    type RecommendedQuestionResult,
    createRecommendedQuestionResult,
    getEmptySearchResults,
} from './empty-search-results';
import { computeFilterSiteSpaceIds, getDisplayedSearchResults } from './filter';
import { useRecentSearchQueries } from './recent-queries';
import { computeRemoteSearchScope } from './remote-scope';
import { SEARCH_FALLBACK_HEADER, type SearchPassStore } from './search-pass-store';
import type {
    OrderedComputedResult,
    SearchResultSource,
    SearchSiteContentScope,
} from './search-types';
import { streamRecommendedQuestions } from './server-actions';
import { type SearchScope, useSearchPass } from './useSearch';
import { useAI } from '@/components/AI';

export type ResultType = RemoteSearchResult | RecommendedQuestionResult;

const SEARCH_ID_BYTES = 16;

type RemoteSearchResult = OrderedComputedResult & SearchResultSource;

type SearchAnswer = {
    scopeKey: string;
    query: string;
    results: RemoteSearchResult[];
};

type RemoteSearchState =
    | { status: 'idle' }
    | { status: 'loading'; requestKey: string; answer?: SearchAnswer }
    | { status: 'ready'; requestKey: string; answer: SearchAnswer }
    | { status: 'error'; requestKey: string };

/**
 * We cache the recommended questions globally to avoid calling the API multiple times
 * when re-opening the search modal. The cache is per space, so that we can
 * have different recommended questions for different spaces of the same site.
 * It should not be used outside of an useEffect.
 */
const cachedRecommendedQuestions: Map<string, RecommendedQuestionResult[]> = new Map();

export function useSearchResults(props: {
    asEmbeddable?: boolean;
    disabled: boolean;
    query: string;
    retainPreviousResults: boolean;
    siteSpaceId: string;
    siteSpaceIds: string[];
    selectedSectionSiteSpaceIds?: string[];
    scope: SearchScope;
    suggestions?: string[];
    /** URL for the search API route (e.g. from linker.toPathInSpace('~gitbook/search')). */
    searchURL: string;
    /** Whether the site has multiple sections. If false, the default scope only shows the current site space. */
    withSections?: boolean;
    /** Returns true when the latest edit completed the query (paste, IME commit), so it is sent without the idle delay. */
    consumeImmediate?: (query: string) => boolean;
}) {
    const {
        asEmbeddable,
        disabled,
        query,
        retainPreviousResults,
        siteSpaceId,
        siteSpaceIds,
        selectedSectionSiteSpaceIds,
        scope,
        suggestions,
        searchURL,
        withSections,
        consumeImmediate,
    } = props;

    const trackEvent = useTrackEvent();
    const searchPass = useSearchPass();

    const filterSiteSpaceIds = React.useMemo(
        () =>
            computeFilterSiteSpaceIds(
                scope,
                siteSpaceId,
                siteSpaceIds,
                withSections,
                selectedSectionSiteSpaceIds
            ),
        [scope, siteSpaceId, siteSpaceIds, withSections, selectedSectionSiteSpaceIds]
    );

    const trackSearchQuery = useEventCallback((query: string, results: RemoteSearchResult[]) => {
        trackEvent({
            type: 'search_type_query',
            query,
            resultsCount: getDisplayedSearchResults(results, filterSiteSpaceIds).length,
        });
    });

    const remoteScope = React.useMemo(
        () =>
            computeRemoteSearchScope(scope, siteSpaceId, siteSpaceIds, selectedSectionSiteSpaceIds),
        [scope, siteSpaceId, siteSpaceIds, selectedSectionSiteSpaceIds]
    );
    const scopeKey = JSON.stringify([
        searchURL,
        asEmbeddable,
        siteSpaceId,
        scope,
        remoteScope,
        filterSiteSpaceIds,
    ]);
    const requestKey = JSON.stringify([scopeKey, query]);

    const [remoteState, setRemoteState] = React.useState<RemoteSearchState>({ status: 'idle' });

    // Track the current in-flight fetch so it can be aborted imperatively
    // when the user navigates away before the request completes.
    const abortRef = React.useRef<(() => void) | null>(null);
    // Sends the pending request now instead of waiting for the idle delay.
    const flushRef = React.useRef<(() => void) | null>(null);

    const { assistants } = useAI();
    const withAI = assistants.length > 0;
    const recentQueries = useRecentSearchQueries(siteSpaceId);

    React.useEffect(() => {
        if (disabled) {
            setRemoteState({ status: 'idle' });
            return;
        }
        if (!query) {
            if (!withAI) {
                setRemoteState({ status: 'idle' });
                return;
            }

            if (cachedRecommendedQuestions.has(siteSpaceId)) {
                const results = cachedRecommendedQuestions.get(siteSpaceId);
                assert(
                    results,
                    `Cached recommended questions should be set for site-space ${siteSpaceId}`
                );
                // Recommended questions are stored as ResultType[] already
                setRemoteState({ status: 'idle' });
                return;
            }

            setRemoteState({ status: 'idle' });

            let cancelled = false;

            // We currently have a bug where the same question can be returned multiple times.
            // This is a workaround to avoid that.
            const questions = new Set<string>();
            let recommendedQuestions: RecommendedQuestionResult[] = [];

            if (suggestions && suggestions.length > 0) {
                suggestions.forEach((question) => {
                    questions.add(question);
                });
                setRemoteState({ status: 'idle' });
                return;
            }

            const timeout = setTimeout(async () => {
                if (cancelled) {
                    return;
                }

                const response = await streamRecommendedQuestions({ siteSpaceId });
                for await (const entry of readStreamableValue(response.stream)) {
                    if (!entry) {
                        continue;
                    }

                    const { question } = entry;
                    if (questions.has(question)) {
                        continue;
                    }

                    questions.add(question);
                    recommendedQuestions = [
                        ...recommendedQuestions,
                        createRecommendedQuestionResult(question, question),
                    ];
                    cachedRecommendedQuestions.set(siteSpaceId, recommendedQuestions);

                    if (!cancelled) {
                        // Recommended questions are handled via a separate path below
                        setRemoteState({ status: 'idle' });
                    }
                }
            }, 100);

            return () => {
                cancelled = true;
                clearTimeout(timeout);
            };
        }
        setRemoteState((state) => {
            const answer = 'answer' in state ? state.answer : undefined;
            return answer?.scopeKey === scopeKey
                ? { status: 'loading', requestKey, answer }
                : { status: 'loading', requestKey };
        });
        let cancelled = false;
        const abortController = new AbortController();
        const send = async () => {
            flushRef.current = null;
            const fetchSearch = (
                scope: Parameters<typeof fetchSearchResults>[1]
            ): Promise<RemoteSearchResult[]> =>
                fetchSearchResults(
                    searchURL,
                    scope,
                    query,
                    abortController.signal,
                    asEmbeddable,
                    searchPass
                );

            try {
                const resultsPromise = fetchSearch(remoteScope);

                const onResults = (results: RemoteSearchResult[]) => {
                    if (cancelled) {
                        return;
                    }

                    if (!results) {
                        // Can happen when the route cannot be found and returns the page's html.
                        setRemoteState({ status: 'error', requestKey });
                        return;
                    }

                    setRemoteState({
                        status: 'ready',
                        requestKey,
                        answer: { scopeKey, query, results },
                    });
                    trackSearchQuery(query, results);
                };
                const onError = () => {
                    if (cancelled) {
                        return;
                    }
                    setRemoteState({ status: 'error', requestKey });
                };

                await resultsPromise.then(onResults, onError);
            } catch {
                // If there is an error, we need to catch it to avoid infinite loading state.
                if (cancelled) {
                    return;
                }
                setRemoteState({ status: 'error', requestKey });
            }
        };
        const timeout = setTimeout(send, consumeImmediate?.(query) ? 0 : 100);
        flushRef.current = () => {
            clearTimeout(timeout);
            void send();
        };

        abortRef.current = () => {
            cancelled = true;
            clearTimeout(timeout);
            abortController.abort();
        };

        return () => {
            cancelled = true;
            clearTimeout(timeout);
            abortController.abort();
            abortRef.current = null;
            flushRef.current = null;
        };
    }, [
        query,
        remoteScope,
        requestKey,
        scopeKey,
        trackSearchQuery,
        withAI,
        siteSpaceId,
        disabled,
        suggestions,
        searchURL,
        asEmbeddable,
        consumeImmediate,
        searchPass,
    ]);

    React.useEffect(() => {
        if (!retainPreviousResults) {
            setRemoteState((state) =>
                state.status === 'loading' && state.answer
                    ? { status: 'loading', requestKey: state.requestKey }
                    : state
            );
        }
    }, [retainPreviousResults, requestKey]);

    const flush = React.useCallback(() => {
        flushRef.current?.();
    }, []);

    const abort = React.useCallback(() => {
        abortRef.current?.();
        abortRef.current = null;
        setRemoteState((prev) => (prev.status === 'loading' ? { status: 'idle' } : prev));
    }, []);

    const answer = 'answer' in remoteState ? remoteState.answer : undefined;
    const visibleAnswer =
        query &&
        !disabled &&
        answer?.scopeKey === scopeKey &&
        (answer.query === query || retainPreviousResults)
            ? answer
            : undefined;

    const streamedQuestions = cachedRecommendedQuestions.get(siteSpaceId);
    const results = React.useMemo<ResultType[]>(() => {
        if (!query) {
            const recommendedQuestions =
                streamedQuestions ??
                suggestions?.map((question, index) =>
                    createRecommendedQuestionResult(`recommended-question-${index}`, question)
                ) ??
                [];

            return getEmptySearchResults({
                withAI,
                recentQueries,
                recommendedQuestions,
            });
        }

        return visibleAnswer
            ? getDisplayedSearchResults(visibleAnswer.results, filterSiteSpaceIds)
            : [];
    }, [
        visibleAnswer,
        query,
        filterSiteSpaceIds,
        withAI,
        streamedQuestions,
        suggestions,
        recentQueries,
    ]);

    return {
        results,
        resultsQuery: visibleAnswer?.query ?? query,
        fetching:
            Boolean(query) &&
            !disabled &&
            (remoteState.status === 'loading' ||
                (remoteState.status !== 'idle' && remoteState.requestKey !== requestKey)),
        error:
            Boolean(query) &&
            !disabled &&
            remoteState.status === 'error' &&
            remoteState.requestKey === requestKey,
        requestKey,
        flush,
        abort,
    };
}

/**
 * Fetch search results from the search API with a search pass, or else from the search API route.
 */
async function fetchSearchResults(
    searchURL: string,
    scope: SearchSiteContentScope,
    query: string,
    signal: AbortSignal,
    asEmbeddable: boolean | undefined,
    searchPass: SearchPassStore | null
): Promise<RemoteSearchResult[]> {
    const directSearchId = generateSearchId();
    const direct = await searchPass?.search({
        query,
        searchId: directSearchId,
        scope,
        signal,
        asEmbeddable: Boolean(asEmbeddable),
    });
    if (direct?.type === 'results') {
        const search = { query, searchId: directSearchId };
        return direct.results.map((result) => ({ ...result, search }));
    }

    const searchId = direct ? generateSearchId() : directSearchId;
    const response = await fetch(searchURL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(direct?.reason ? { [SEARCH_FALLBACK_HEADER]: direct.reason } : {}),
        },
        body: JSON.stringify({
            asEmbeddable,
            query,
            searchId,
            scope,
        }),
        signal,
    });

    if (!response.ok) {
        throw new Error(`Search request failed: ${response.status}`);
    }

    const results: OrderedComputedResult[] = await response.json();
    const search = { query, searchId };
    return results.map((result) => ({ ...result, search }));
}

function generateSearchId() {
    const bytes = globalThis.crypto?.getRandomValues(new Uint8Array(SEARCH_ID_BYTES));
    return bytes && Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
