'use client';

import dynamic from 'next/dynamic';
import React, { useRef } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';

import { CustomizationSearchStyle, SiteInsightsAskTrigger } from '@gitbook/api';

import { useOpenAssistant } from '../AI';
import { AIChatButton } from '../AIChat';
import { useIsMobile } from '../hooks/useIsMobile';
import { Button, Popover } from '../primitives';
import { KeyboardShortcut } from '../primitives/KeyboardShortcut';
import { SideSheet } from '../primitives/SideSheet';
import type { SearchBaseProps } from './search-props';
import { SearchInput } from './SearchInput';
import { SearchLiveResultsAnnouncer } from './SearchLiveResultsAnnouncer';
import { SearchScopeControl } from './SearchScopeControl';
import { useSearchController } from './useSearchController';
import { useSearchPopupFocusTrap } from './useSearchPopupFocusTrap';
import { t, tString, useLanguage } from '@/intl/client';
import { tcls } from '@/lib/tailwind';

const SearchFrame = dynamic(() => import('./SearchFrame').then((mod) => mod.SearchFrame), {
    ssr: false,
});

const SearchFullScreen = dynamic(
    () => import('./SearchFullScreen').then((mod) => mod.SearchFullScreen),
    { ssr: false }
);

/** Load the full-screen search ahead of its first opening, so typing that opens it isn't lost. */
function preloadSearchFullScreen() {
    void import('./SearchFullScreen');
}

interface SearchContainerProps extends SearchBaseProps {
    style: CustomizationSearchStyle;
    className?: string;
    viewport?: 'desktop' | 'mobile';
}

/**
 * Client component to render the search input and results.
 */
export function SearchContainer({
    style,
    className,
    viewport,
    ...searchProps
}: SearchContainerProps) {
    const searchInputRef = useRef<HTMLDivElement>(null);
    const [searchPopup, setSearchPopup] = React.useState<HTMLDivElement | null>(null);
    const language = useLanguage();
    const usesSideSheet = useIsMobile(768);
    // The header and sidebar copies are shown and hidden by CSS at the `lg` breakpoint.
    const belowLg = useIsMobile();
    const visible = viewport === 'desktop' ? !belowLg : viewport === 'mobile' ? belowLg : true;
    const fullScreen = searchProps.withFullScreen;
    const withScope = searchProps.withVariants || searchProps.withSections;
    const {
        assistants,
        askQuery,
        askCount,
        askInAssistant,
        close,
        cursor,
        error,
        fetching,
        onInputKeyDown,
        inputHandlers,
        onResultSelect,
        onResultHover,
        open,
        query,
        results,
        resultsId,
        resultsQuery,
        resultsRef,
        searchValue,
        setQuery,
        showAsk,
        state,
        withAI,
        withSearchAI,
        scopeControl,
        filterScope,
    } = useSearchController(searchProps, { requestsEnabled: visible });
    const openAssistant = useOpenAssistant();
    const uiAssistants = assistants.filter((assistant) => assistant.ui === true);

    // ⌘K, or typing right after tabbing to the input, opens it before a focus could load it.
    // Once loaded it mounts closed: a dialog mounted already open skips its fade-in.
    const [fullScreenLoaded, setFullScreenLoaded] = React.useState(false);
    React.useEffect(() => {
        if (!fullScreen || !visible) {
            return;
        }
        let cancelled = false;
        const preload = () => {
            void import('./SearchFullScreen').then(() => {
                if (!cancelled) {
                    setFullScreenLoaded(true);
                }
            });
        };
        // Safari has no `requestIdleCallback`.
        if (typeof window.requestIdleCallback === 'function') {
            const handle = window.requestIdleCallback(preload, { timeout: 2000 });
            return () => {
                cancelled = true;
                window.cancelIdleCallback(handle);
            };
        }
        const handle = window.setTimeout(preload);
        return () => {
            cancelled = true;
            window.clearTimeout(handle);
        };
    }, [fullScreen, visible]);

    useHotkeys(
        'mod+k',
        (e) => {
            e.preventDefault();
            open();
        },
        {
            enableOnFormTags: true,
            // Match the produced key, not the physical key position, so non-QWERTY
            // layouts don't trigger the shortcut by position. RND-11340.
            useKey: true,
        }
    );

    useHotkeys(
        'mod+i',
        (e) => {
            e.preventDefault();
            if (state?.open && query && askCount > 0) {
                askInAssistant();
                return;
            }
            const assistant = assistants[0];
            if (!assistant) {
                return;
            }
            if (fullScreen && state?.open && assistant.mode !== 'search') {
                // The assistant opens beside the page, under the full-screen search. Wait for the
                // close to render: `setSearchState` builds on the rendered state, which some
                // assistants update too.
                void close().then(() =>
                    openAssistant({ assistant, trigger: SiteInsightsAskTrigger.Shortcut })
                );
                return;
            }
            openAssistant({ assistant, trigger: SiteInsightsAskTrigger.Shortcut });
        },
        {
            enableOnFormTags: true,
            // Match the produced key so Dvorak ⌘-C (physical "I" key) copies
            // instead of opening the Assistant. RND-11340.
            useKey: true,
        }
    );

    React.useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                close();
            }
        };
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [close]);

    const searchResultsActiveDescendant =
        cursor !== null && cursor < results.length ? `${resultsId}-${cursor}` : undefined;
    const isSearchOpen = Boolean(visible && (state?.open ?? false));
    const shouldFillHeight = Boolean(query || showAsk);

    // The SideSheet always renders its children (it hides them with CSS, unlike the desktop
    // Popover which mounts its content on open). Mounting the frame only after the first open
    // keeps the dynamic SearchFrame chunk off the mobile startup path, while leaving it mounted
    // afterwards so the sheet's exit animation isn't cut short.
    const [wasSearchOpened, setWasSearchOpened] = React.useState(false);
    React.useEffect(() => {
        if (isSearchOpen) {
            setWasSearchOpened(true);
        }
    }, [isSearchOpen]);

    const shouldShowSearchFrame =
        !fullScreen &&
        (usesSideSheet
            ? Boolean(state?.open || state?.query || wasSearchOpened)
            : Boolean(state?.query || withAI));

    useSearchPopupFocusTrap({ close, searchInputRef, searchPopup, usesSideSheet });

    const scopeControlNode = withScope ? <SearchScopeControl {...scopeControl} /> : null;

    const frameInput = (
        <SearchInput
            aria-activedescendant={searchResultsActiveDescendant}
            aria-controls={resultsId}
            onChange={setQuery}
            onKeyDown={onInputKeyDown}
            {...inputHandlers}
            value={searchValue}
            withAI={withSearchAI}
            isOpen={isSearchOpen}
            mode="frame"
            resultsCount={results.length}
            fetching={fetching}
            showAsk={showAsk}
        >
            <SearchLiveResultsAnnouncer
                count={results.length}
                showing={Boolean(searchValue) && !fetching}
            />
        </SearchInput>
    );

    const searchFullScreen =
        fullScreen && (fullScreenLoaded || isSearchOpen || wasSearchOpened) ? (
            <SearchFullScreen
                open={isSearchOpen}
                query={query}
                askQuery={askQuery}
                showAsk={showAsk}
                // `close` navigates to its argument: keep the Close button's click event out of it.
                onClose={() => close()}
                input={frameInput}
                results={results}
                resultsId={resultsId}
                resultsQuery={resultsQuery}
                resultsRef={resultsRef}
                cursor={cursor}
                fetching={fetching}
                error={error}
                onResultSelect={onResultSelect}
                onResultHover={onResultHover}
                scope={withScope ? filterScope : null}
            />
        ) : null;

    const searchFrame = shouldShowSearchFrame ? (
        <SearchFrame
            askQuery={askQuery}
            cursor={cursor}
            error={error}
            fetching={fetching}
            input={usesSideSheet ? frameInput : undefined}
            query={query}
            results={results}
            resultsId={resultsId}
            resultsQuery={resultsQuery}
            resultsRef={resultsRef}
            onResultSelect={onResultSelect}
            onResultHover={onResultHover}
            showAsk={showAsk}
            scopeControl={scopeControlNode}
            fillHeight={usesSideSheet || shouldFillHeight}
        />
    ) : null;

    return (
        <>
            {usesSideSheet ? (
                <Button
                    data-testid="search-button"
                    icon="search"
                    variant="header"
                    size="medium"
                    iconOnly
                    label={
                        <div className="flex items-center gap-2">
                            {t(language, withSearchAI ? 'search_or_ask' : 'search')}
                            <KeyboardShortcut
                                keys={['mod', 'k']}
                                className="border-tint-11 text-tint-1"
                            />
                        </div>
                    }
                    active={isSearchOpen}
                    onClick={open}
                    className={className}
                    aria-label={tString(language, withSearchAI ? 'search_or_ask' : 'search')}
                    aria-expanded={isSearchOpen}
                    aria-controls={resultsId}
                />
            ) : fullScreen ? (
                <SearchInput
                    ref={searchInputRef}
                    aria-controls={resultsId}
                    onChange={setQuery}
                    onKeyDown={(event) => {
                        if (
                            event.key === 'Enter' ||
                            event.key === 'ArrowDown' ||
                            event.key === ' ' ||
                            // An IME or a virtual keyboard composing: the full-screen input takes it.
                            event.key === 'Process' ||
                            event.key === 'Unidentified' ||
                            event.nativeEvent.isComposing
                        ) {
                            event.preventDefault();
                            open();
                        } else if (
                            event.key.length === 1 &&
                            !event.metaKey &&
                            !event.ctrlKey &&
                            !event.altKey
                        ) {
                            // A character typed here goes on with the query in the full-screen search.
                            event.preventDefault();
                            setQuery(searchValue + event.key);
                        }
                    }}
                    onPaste={(event) => {
                        event.preventDefault();
                        setQuery(searchValue + event.clipboardData.getData('text'));
                    }}
                    {...inputHandlers}
                    value={searchValue}
                    readOnly
                    withAI={withSearchAI}
                    // The full-screen search has its own input: this one only opens it, on a click
                    // or a key, but not on focus, so tabbing through the page doesn't.
                    isOpen={false}
                    onFocus={preloadSearchFullScreen}
                    onClick={open}
                    className={className}
                    resultsCount={0}
                    fetching={false}
                    showAsk={false}
                />
            ) : (
                <>
                    <SearchInput
                        ref={searchInputRef}
                        aria-activedescendant={searchResultsActiveDescendant}
                        aria-controls={resultsId}
                        onChange={setQuery}
                        onKeyDown={onInputKeyDown}
                        {...inputHandlers}
                        value={searchValue}
                        withAI={withSearchAI}
                        isOpen={isSearchOpen}
                        className={className}
                        onFocus={open}
                        resultsCount={results.length}
                        fetching={fetching}
                        showAsk={showAsk}
                    >
                        <SearchLiveResultsAnnouncer
                            count={results.length}
                            showing={Boolean(searchValue) && !fetching}
                        />
                    </SearchInput>
                    {/* Anchored, not triggered: a trigger gives the input button semantics and
                        swallows the space bar. */}
                    <Popover
                        content={searchFrame}
                        anchor={searchInputRef}
                        popupRef={setSearchPopup}
                        popupTestId="search-popover"
                        rootProps={{
                            open: isSearchOpen,
                            onOpenChange: (nextOpen, eventDetails) => {
                                if (nextOpen) {
                                    open();
                                    return;
                                }
                                // Without a trigger, the input counts as outside the popover.
                                if (
                                    eventDetails.reason === 'outside-press' &&
                                    searchInputRef.current?.contains(
                                        eventDetails.event.target as Node
                                    )
                                ) {
                                    eventDetails.cancel();
                                    return;
                                }
                                close();
                            },
                        }}
                        positionerProps={{
                            // The input sits in a sticky header or sidebar: an absolute popover
                            // scrolls with the page and only snaps back a frame later.
                            positionMethod: 'fixed',
                            align: 'start',
                            sideOffset: 8,
                            collisionPadding: {
                                top: 16,
                                right: 16,
                                bottom: 32,
                                left: 16,
                            },
                        }}
                        popupProps={{
                            initialFocus: false,
                            // Restoring focus to the input would re-fire `onFocus` and reopen it.
                            finalFocus: false,
                            className: tcls(
                                '@container flex flex-col overflow-hidden bg-tint-base has-[.empty]:hidden w-128 p-0 max-w-[min(var(--available-width),32rem)]',
                                shouldFillHeight
                                    ? 'h-[min(32rem,var(--available-height))]'
                                    : 'max-h-[min(32rem,var(--available-height))]'
                            ),
                        }}
                    />
                </>
            )}
            {searchFullScreen}
            {usesSideSheet && !fullScreen ? (
                <SideSheet
                    side="right"
                    open={isSearchOpen}
                    onOpenChange={(open) => {
                        if (!open) {
                            close();
                        }
                    }}
                    modal
                    withOverlay
                    withCloseButton
                    className="mx-auto w-96 border-l border-tint-subtle bg-tint-base"
                >
                    {searchFrame}
                </SideSheet>
            ) : null}
            {uiAssistants.map((assistant, index) => (
                <AIChatButton
                    key={assistant.id}
                    assistant={assistant}
                    withShortcut={index === 0}
                    showLabel={
                        uiAssistants.length === 1 && style === CustomizationSearchStyle.Prominent
                    }
                />
            ))}
        </>
    );
}
