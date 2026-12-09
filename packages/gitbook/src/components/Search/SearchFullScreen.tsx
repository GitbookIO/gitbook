'use client';

import { Dialog } from '@base-ui/react/dialog';
import React from 'react';

import { useAI } from '../AI';
import { Button } from '../primitives';
import { SearchAskAnswer } from './SearchAskAnswer';
import { SearchAskBar } from './SearchAskBar';
import { SearchAskProvider, useSearchAskState } from './SearchAskContext';
import { SearchFullScreenSidebar } from './SearchFullScreenSidebar';
import { SearchFullScreenTabs } from './SearchFullScreenTabs';
import { SearchResults, type SearchResultsRef } from './SearchResults';
import type { SearchScopeControlProps } from './SearchScopeControl';
import type { ResultType } from './useSearchResults';
import { tString, useLanguage } from '@/intl/client';
import { tcls } from '@/lib/tailwind';

/** The header and the results line up on the same width. */
const CONTAINER_CLASSNAME = 'mx-auto flex w-full max-w-4xl px-4 sm:px-6';
/** Room for the filters beside the results on large screens; smaller ones show them as tabs. */
const WITH_SIDEBAR_CLASSNAME = 'lg:max-w-6xl';

/**
 * Search that takes over the screen: the query on top, and the results below with the sections to
 * search beside them, or above them on small screens.
 */
export function SearchFullScreen(props: {
    open: boolean;
    query: string;
    /** The question an AI search answers, shown instead of the results while `showAsk`. */
    askQuery: string;
    showAsk: boolean;
    /** Resolves once the search state has been updated. */
    onClose: () => Promise<unknown>;
    /** The search input, wired to the search like the popover's. */
    input: React.ReactNode;
    results: ResultType[];
    resultsId: string;
    resultsQuery: string;
    resultsRef: React.Ref<SearchResultsRef>;
    cursor: number | null;
    fetching: boolean;
    error: boolean;
    onResultSelect: () => void;
    onResultHover: (index: number) => void;
    /** Without sections or variants to pick, there is no scope to filter. */
    scope: SearchScopeControlProps | null;
}) {
    const {
        open,
        query,
        askQuery,
        showAsk,
        onClose,
        input,
        results,
        resultsId,
        resultsQuery,
        resultsRef,
        cursor,
        fetching,
        error,
        onResultSelect,
        onResultHover,
        scope,
    } = props;
    const language = useLanguage();
    const { assistants } = useAI();
    const searchAsk = useSearchAskState();
    const withTabs = Boolean(scope) && !showAsk;

    const listRef = React.useRef<HTMLDivElement>(null);
    const highlightRef = React.useRef<HTMLDivElement>(null);
    useSlidingHighlight({ listRef, highlightRef, resultsId, cursor });

    return (
        <SearchAskProvider value={searchAsk}>
            <Dialog.Root
                open={open}
                // Base UI's scroll lock could outlive the search across navigations; globals.css locks the page while the popup is open.
                modal="trap-focus"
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
                        data-search-full-screen
                        className="outline-hidden data-ending-style:opacity-0 data-starting-style:opacity-0 data-ending-style:duration-150 data-ending-style:ease-in fixed inset-0 z-50 flex flex-col bg-tint-base transition-opacity duration-200 ease-out"
                    >
                        <div className="relative shrink-0 border-b border-tint-subtle">
                            <div
                                className={tcls(
                                    CONTAINER_CLASSNAME,
                                    scope ? WITH_SIDEBAR_CLASSNAME : null,
                                    'items-center gap-2',
                                    withTabs ? 'pt-3 lg:pb-3' : 'py-3'
                                )}
                            >
                                {input}
                                <Button
                                    variant="blank"
                                    size="medium"
                                    iconOnly
                                    icon="close"
                                    label={tString(language, 'close')}
                                    className="shrink-0"
                                    onClick={onClose}
                                />
                            </div>
                            {scope && withTabs ? (
                                <SearchFullScreenTabs
                                    scope={scope}
                                    className={tcls(
                                        CONTAINER_CLASSNAME,
                                        'mt-2 animate-blur-in lg:hidden'
                                    )}
                                />
                            ) : null}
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
                        {/* Sized as a container, so the sticky sidebar fits its height. */}
                        <div className="min-h-0 flex-1 overflow-y-auto [container-type:size]">
                            {showAsk ? (
                                <div className={tcls(CONTAINER_CLASSNAME, 'flex-col py-4')}>
                                    <SearchAskAnswer query={askQuery} fullScreen />
                                </div>
                            ) : (
                                <div
                                    className={tcls(
                                        CONTAINER_CLASSNAME,
                                        scope ? WITH_SIDEBAR_CLASSNAME : null,
                                        'py-4 lg:gap-10'
                                    )}
                                >
                                    {scope ? (
                                        <SearchFullScreenSidebar
                                            scope={scope}
                                            className="sticky top-4 hidden max-h-[calc(100cqh-2rem)] w-56 shrink-0 self-start overflow-y-auto lg:flex"
                                        />
                                    ) : null}
                                    <div className="flex min-w-0 grow flex-col">
                                        {query && assistants.length > 0 ? (
                                            <div className="-mx-3 mb-2 flex flex-col border-b border-tint-subtle pb-2">
                                                {assistants.map((assistant, index) => (
                                                    <SearchAskBar
                                                        key={assistant.id}
                                                        query={query}
                                                        assistant={assistant}
                                                        active={cursor === results.length + index}
                                                        onHover={() =>
                                                            onResultHover(results.length + index)
                                                        }
                                                        onSelect={onResultSelect}
                                                    />
                                                ))}
                                            </div>
                                        ) : null}
                                        <div
                                            ref={listRef}
                                            className={tcls(
                                                // Results line up with the header's text; their padding hangs outside.
                                                '-mx-3 flex flex-col',
                                                // The highlight slides behind the active result instead.
                                                'relative isolate grow transition-opacity duration-200 motion-reduce:transition-none [&_[role=option].is-active]:bg-transparent',
                                                // Results of the previous query stay, dimmed, until the new ones replace them.
                                                fetching && results.length > 0
                                                    ? 'opacity-50 delay-150'
                                                    : null
                                            )}
                                        >
                                            <div
                                                ref={highlightRef}
                                                aria-hidden
                                                className="absolute inset-x-0 top-0 -z-10 bg-primary opacity-0 transition-[transform,height,opacity] duration-200 ease-out rounded-corners:rounded-md circular-corners:rounded-2xl motion-reduce:transition-none"
                                            />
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
                                                layout="full-screen"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </Dialog.Popup>
                </Dialog.Portal>
            </Dialog.Root>
        </SearchAskProvider>
    );
}

/**
 * Move one highlight behind the active result, so it slides from result to result rather than
 * jumping. Written to the element directly: it follows the cursor and the list's size, which
 * changes as results come in.
 */
function useSlidingHighlight(props: {
    listRef: React.RefObject<HTMLDivElement | null>;
    highlightRef: React.RefObject<HTMLDivElement | null>;
    resultsId: string;
    cursor: number | null;
}) {
    const { listRef, highlightRef, resultsId, cursor } = props;

    React.useLayoutEffect(() => {
        const list = listRef.current;
        const highlight = highlightRef.current;
        if (!list || !highlight) {
            return;
        }

        const place = () => {
            const option =
                cursor === null ? null : document.getElementById(`${resultsId}-${cursor}`);
            if (!option || !list.contains(option)) {
                highlight.style.opacity = '0';
                return;
            }

            // Layout offsets, not client rects: results moving into place are mid-transform.
            let top = 0;
            for (
                let element: HTMLElement | null = option;
                element && element !== list;
                element = element.offsetParent as HTMLElement | null
            ) {
                top += element.offsetTop;
            }

            const transform = `translateY(${top}px)`;
            const height = `${option.offsetHeight}px`;
            if (highlight.style.opacity !== '1') {
                // Appear where the result is rather than slide in from the last place.
                highlight.style.transitionProperty = 'opacity';
                highlight.style.transform = transform;
                highlight.style.height = height;
                highlight.getBoundingClientRect();
                highlight.style.transitionProperty = '';
            } else {
                highlight.style.transform = transform;
                highlight.style.height = height;
            }
            highlight.style.opacity = '1';
        };

        place();
        const observer = new ResizeObserver(place);
        observer.observe(list);
        return () => observer.disconnect();
    }, [listRef, highlightRef, resultsId, cursor]);
}
