'use client';
import { SiteInsightsAskTrigger } from '@gitbook/api';

import { addRecentSearchQuery } from './recent-queries';
import { SearchResultItem } from './SearchResultItem';
import { useSearchLink } from './useSearch';
import type { Assistant } from '@/components/AI';
import { useCurrentContent } from '@/components/hooks';
import { t, tString, useLanguage } from '@/intl/client';

/**
 * Single-line row under the search results.
 * Clicking opens the AI assistant with the current query.
 */
export function SearchAskBar(props: {
    query: string;
    assistant: Assistant;
    active?: boolean;
    onHover?: () => void;
    onSelect?: () => void;
    className?: string;
}) {
    const { query, assistant, active = false, onHover, onSelect, className } = props;
    const language = useLanguage();
    const { siteSpaceId } = useCurrentContent();
    const getSearchLinkProps = useSearchLink();

    const linkProps = getSearchLinkProps(
        {
            ask: query,
            query: null,
            open: assistant.mode === 'search',
        },
        () => {
            if (assistant.mode === 'search' && siteSpaceId) {
                addRecentSearchQuery(siteSpaceId, query, 'ask');
            }
            onSelect?.();
            assistant.open(query, SiteInsightsAskTrigger.Search);
        }
    );

    return (
        <SearchResultItem
            {...linkProps}
            active={active}
            onHover={onHover}
            action={tString(language, 'ask')}
            leadingIcon={assistant.icon}
            data-testid="search-ask-question"
            className={className}
        >
            <div className="line-clamp-1">
                {t(language, 'ai_chat_ask_query', assistant.label, query)}
            </div>
        </SearchResultItem>
    );
}
