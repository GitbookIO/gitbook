import React from 'react';

import { Icon } from '@gitbook/icons';

import { Favicon } from '../utils';
import { HighlightQuery } from './HighlightQuery';
import type { ComputedRecordResult, SearchResultSource, SearchResultsLayout } from './search-types';
import { SearchResultItem } from './SearchResultItem';
import { tString, useLanguage } from '@/intl/client';

export const SearchRecordResultItem = React.forwardRef(function SearchRecordResultItem(
    props: {
        query: string;
        item: ComputedRecordResult & SearchResultSource;
        position: number;
        resultsCount: number;
        active: boolean;
        style?: React.CSSProperties;
        layout?: SearchResultsLayout;
    },
    ref: React.Ref<HTMLAnchorElement>
) {
    const {
        query,
        item,
        active,
        position,
        resultsCount,
        style,
        layout = 'popover',
        ...rest
    } = props;
    const language = useLanguage();

    const domain = getDomain(item.href);

    const insights = {
        type: 'search_open_result' as const,
        ...item.search,
        position,
        resultsCount,
        result: {
            recordId: item.id,
        },
    };

    return (
        <SearchResultItem
            ref={ref}
            href={item.href}
            active={active}
            data-testid="search-record-result"
            action={tString(language, 'view')}
            leadingIcon={
                <Favicon
                    url={item.href}
                    className="size-4"
                    fallback={<Icon icon="memo" className="size-4" />}
                />
            }
            insights={insights}
            aria-label={tString(language, 'search_page_result_title', item.title)}
            style={{ ...style }}
            withChevron={layout !== 'full-screen'}
            {...rest}
        >
            <p className="line-clamp-2 text-base font-semibold leading-snug text-tint-strong">
                <HighlightQuery query={query} text={item.title} />
            </p>
            {domain ? (
                <p className="text-sm text-tint/7 group-[.is-active]:text-tint contrast-more:text-tint">
                    {domain}
                </p>
            ) : null}
        </SearchResultItem>
    );
});

/**
 * Get the domain from a URL.
 */
function getDomain(input: string) {
    try {
        const url = new URL(input);
        return url.hostname;
    } catch {
        return null;
    }
}
