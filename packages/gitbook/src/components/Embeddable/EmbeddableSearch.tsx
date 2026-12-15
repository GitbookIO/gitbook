'use client';

import React from 'react';

import { SiteInsightsDisplayContext } from '@gitbook/api';

import { useTrackEvent } from '../Insights';
import { LinkContext } from '../primitives';
import { useIsVisible } from '../VisibilityContext';
import {
    EmbeddableIframeButtons,
    EmbeddableIframeCloseButton,
    EmbeddableIframeTabs,
    useEmbeddableLinkContext,
} from './EmbeddableIframeAPI';
import {
    type SearchBaseProps,
    SearchFrame,
    SearchInput,
    SearchLiveResultsAnnouncer,
    SearchScopeControl,
    useSearchController,
} from '@/components/Search';

type EmbeddableSearchProps = {
    baseURL: string;
    siteTitle: string;
    searchProps: SearchBaseProps;
};

export function EmbeddableSearch(props: EmbeddableSearchProps) {
    const { baseURL, searchProps, siteTitle } = props;
    const { hasDocsTab, linkContext } = useEmbeddableLinkContext();

    const trackEvent = useTrackEvent();
    const isVisible = useIsVisible();
    React.useEffect(() => {
        if (!isVisible) {
            return;
        }

        trackEvent(
            { type: 'search_open' },
            { pageId: null, displayContext: SiteInsightsDisplayContext.Embed }
        );
    }, [trackEvent, isVisible]);

    const tabsRef = React.useRef<HTMLDivElement>(null);
    const {
        askQuery,
        close,
        cursor,
        error,
        fetching,
        onInputKeyDown,
        inputHandlers,
        onResultSelect,
        onResultHover,
        query,
        results,
        resultsId,
        resultsQuery,
        resultsRef,
        searchValue,
        setQuery,
        showAsk,
        withSearchAI,
        scopeControl,
    } = useSearchController(
        // The embed shows the popover's frame, even for a site with the full-screen search.
        { ...searchProps, asEmbeddable: hasDocsTab, withFullScreen: false },
        { restoreLastQueryOnMount: true }
    );

    return (
        <LinkContext value={linkContext}>
            <SearchFrame
                asEmbeddable={hasDocsTab}
                askQuery={askQuery}
                cursor={cursor}
                error={error}
                fetching={fetching}
                fillHeight={true}
                query={query}
                results={results}
                resultsId={resultsId}
                resultsQuery={resultsQuery}
                resultsRef={resultsRef}
                onResultSelect={onResultSelect}
                onResultHover={onResultHover}
                showAsk={showAsk}
                dataTestId="embed-search"
                input={
                    <SearchInput
                        aria-activedescendant={
                            cursor !== null ? `${resultsId}-${cursor}` : undefined
                        }
                        aria-controls={resultsId}
                        onChange={setQuery}
                        onKeyDown={onInputKeyDown}
                        {...inputHandlers}
                        value={searchValue}
                        withAI={withSearchAI}
                        isOpen={true}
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
                }
                sidebar={
                    <>
                        <EmbeddableIframeTabs
                            ref={tabsRef}
                            active="search"
                            baseURL={baseURL}
                            siteTitle={siteTitle}
                            onNavigate={close}
                        />
                        <EmbeddableIframeButtons />
                        <EmbeddableIframeCloseButton onClose={close} />
                    </>
                }
                scopeControl={
                    searchProps.withVariants || searchProps.withSections ? (
                        <SearchScopeControl {...scopeControl} />
                    ) : null
                }
            />
        </LinkContext>
    );
}
