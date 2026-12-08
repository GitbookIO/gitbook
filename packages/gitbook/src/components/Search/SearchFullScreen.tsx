'use client';

import { Dialog } from '@base-ui/react/dialog';
import React from 'react';

import { Button } from '../primitives';
import { KeyboardShortcut } from '../primitives/KeyboardShortcut';
import { SearchFullScreenAnswer } from './SearchFullScreenAnswer';
import { SearchFullScreenFilters } from './SearchFullScreenFilters';
import { SearchResults, type SearchResultsRef } from './SearchResults';
import { SearchScopeControl, type SearchScopeControlProps } from './SearchScopeControl';
import type { ResultType } from './useSearchResults';
import { tString, useLanguage } from '@/intl/client';
import { tcls } from '@/lib/tailwind';

/**
 * Search that takes over the screen: the query on top, the filters beside, and the AI answer above
 * the results, which get the room of the page.
 */
export function SearchFullScreen(props: {
    open: boolean;
    /** Resolves once the search state has been updated. */
    onClose: () => Promise<unknown>;
    /** The search input, wired to the search like the popover's. */
    input: React.ReactNode;
    query: string;
    siteSpaceId: string;
    results: ResultType[];
    resultsId: string;
    resultsQuery: string;
    resultsRef: React.Ref<SearchResultsRef>;
    cursor: number | null;
    fetching: boolean;
    error: boolean;
    onResultSelect: () => void;
    onResultHover: (index: number) => void;
    onSearch: (query: string) => void;
    onAskAssistant: (index: number) => void;
    /** Without sections or variants to pick, there is no scope to filter. */
    scope: SearchScopeControlProps | null;
}) {
    const {
        open,
        onClose,
        input,
        query,
        siteSpaceId,
        results,
        resultsId,
        resultsQuery,
        resultsRef,
        cursor,
        fetching,
        error,
        onResultSelect,
        onResultHover,
        onSearch,
        onAskAssistant,
        scope,
    } = props;
    const language = useLanguage();

    return (
        <Dialog.Root
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen) {
                    void onClose();
                }
            }}
        >
            <Dialog.Portal>
                {/* Over the AI chat side sheet and the cookies toast; its menus and tooltips portal after it, so stay above. */}
                <Dialog.Popup
                    aria-label={tString(language, 'search')}
                    data-testid="search-full-screen"
                    className="data-closed:animate-fade-out data-open:animate-fade-in outline-hidden fixed inset-0 z-50 flex flex-col bg-tint-base"
                >
                    <div className="relative shrink-0 border-b border-tint-subtle">
                        <div className="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
                            {input}
                            <Button
                                variant="secondary"
                                size="medium"
                                label={tString(language, 'close')}
                                trailing={
                                    <KeyboardShortcut keys={['esc']} className="max-md:hidden" />
                                }
                                onClick={onClose}
                            />
                        </div>
                        <div
                            aria-hidden
                            className={tcls(
                                'pointer-events-none absolute inset-x-0 -bottom-px h-0.5 overflow-hidden',
                                fetching ? 'block animate-fade-in' : 'hidden'
                            )}
                        >
                            <div className="h-full w-full origin-left animate-crawl bg-primary-solid" />
                        </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <div className="mx-auto flex w-full max-w-6xl gap-10 px-4 sm:px-6">
                            <aside
                                aria-label={tString(language, 'search_scope_title')}
                                className="sticky top-0 hidden w-56 shrink-0 self-start py-6 lg:block"
                            >
                                <SearchFullScreenFilters
                                    scope={scope}
                                    siteSpaceId={siteSpaceId}
                                    query={query}
                                    onSearch={onSearch}
                                />
                            </aside>
                            <div className="flex min-w-0 max-w-3xl flex-1 flex-col gap-6 py-6">
                                {scope ? (
                                    // The sidebar's filters, as a toolbar where it doesn't fit.
                                    <div className="-my-2 flex text-sm text-tint lg:hidden">
                                        <SearchScopeControl {...scope} />
                                    </div>
                                ) : null}
                                {query ? (
                                    <SearchFullScreenAnswer
                                        query={query}
                                        siteSpaceId={siteSpaceId}
                                        onAskAssistant={onAskAssistant}
                                        onSearch={onSearch}
                                        onClose={onClose}
                                    />
                                ) : null}
                                <SearchResults
                                    ref={resultsRef}
                                    id={resultsId}
                                    query={resultsQuery}
                                    results={results}
                                    fetching={fetching}
                                    cursor={cursor}
                                    error={error}
                                    onResultSelect={onResultSelect}
                                    onResultHover={onResultHover}
                                />
                            </div>
                        </div>
                    </div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
