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
    /** The header input the search grows out of and shrinks back into, where it is on screen. */
    origin?: React.RefObject<HTMLElement | null>;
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
        origin,
    } = props;
    const language = useLanguage();

    const popupRef = React.useRef<HTMLDivElement | null>(null);
    const setPopup = React.useCallback(
        (popup: HTMLDivElement | null) => {
            popupRef.current = popup;
            if (popup) {
                setOrigin(popup, origin?.current ?? null);
            }
        },
        [origin]
    );
    // Measured again on close, in case the window was resized while open.
    React.useLayoutEffect(() => {
        if (!open && popupRef.current) {
            setOrigin(popupRef.current, origin?.current ?? null);
        }
    }, [open, origin]);

    const listRef = React.useRef<HTMLDivElement>(null);
    const highlightRef = React.useRef<HTMLDivElement>(null);
    useSlidingHighlight({ listRef, highlightRef, resultsId, cursor });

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
                    ref={setPopup}
                    aria-label={tString(language, 'search')}
                    data-testid="search-full-screen"
                    className={tcls(
                        'group outline-hidden fixed inset-0 z-50 flex flex-col bg-tint-base',
                        'transition-[clip-path,opacity,translate] duration-350 ease-[cubic-bezier(0.2,0,0,1)] data-ending-style:duration-200 data-ending-style:ease-in motion-reduce:transition-none',
                        // A sheet on phones, where the header has no input to grow out of.
                        'max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full',
                        'md:data-ending-style:opacity-0 md:data-starting-style:opacity-0',
                        // Grows out of the header input instead of fading, where the input is on screen.
                        'md:data-origin:[clip-path:inset(0_round_0)] md:data-origin:data-ending-style:opacity-100 md:data-origin:data-starting-style:opacity-100 md:data-origin:data-ending-style:[clip-path:var(--search-origin)] md:data-origin:data-starting-style:[clip-path:var(--search-origin)]'
                    )}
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
                    <div className="md:group-data-ending-style:opacity-0 md:group-data-ending-style:delay-0 md:group-data-ending-style:duration-150 md:group-data-starting-style:translate-y-2 md:group-data-starting-style:opacity-0 min-h-0 flex-1 overflow-y-auto motion-reduce:transition-none md:transition-[opacity,translate] md:delay-75 md:duration-300">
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
                                <div
                                    ref={listRef}
                                    className={tcls(
                                        // The highlight slides behind the active result instead.
                                        'relative isolate flex grow flex-col transition-opacity duration-200 motion-reduce:transition-none [&_[role=option].is-active]:bg-transparent',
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
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}

/** Clip the popup to the input it grows out of while it opens and closes, or let it fade. */
function setOrigin(popup: HTMLElement, origin: HTMLElement | null) {
    const clear = () => {
        delete popup.dataset.origin;
        popup.style.removeProperty('--search-origin');
    };
    if (!origin) {
        clear();
        return;
    }

    // Before measuring: the layout read settles the styles the opening transitions start from.
    popup.dataset.origin = '';
    const rect = origin.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
        clear();
        return;
    }

    const bounds = popup.getBoundingClientRect();
    const inset = [
        rect.top - bounds.top,
        bounds.right - rect.right,
        bounds.bottom - rect.bottom,
        rect.left - bounds.left,
    ]
        .map((value) => `${Math.max(0, value)}px`)
        .join(' ');
    const radius = getComputedStyle(origin).borderTopLeftRadius;
    popup.style.setProperty('--search-origin', `inset(${inset} round ${radius})`);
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
