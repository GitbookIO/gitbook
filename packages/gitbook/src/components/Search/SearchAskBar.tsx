'use client';

import { AISearchIcon } from '../AIChat';
import { addRecentSearchQuery } from './recent-queries';
import { SearchResultItem } from './SearchResultItem';
import { useSearchLink } from './useSearch';
import { useSearchAskPreview } from './useSearchAskPreview';
import type { Assistant } from '@/components/AI';
import { useCurrentContent } from '@/components/hooks';
import { t, tString, useLanguage } from '@/intl/client';

/**
 * Sticky bar at the bottom of the search frame.
 * Clicking opens the AI assistant with the current query.
 * When the query reads as a question, it previews the start of the answer.
 */
export function SearchAskBar(props: {
    query: string;
    assistant: Assistant;
    active?: boolean;
    asEmbeddable?: boolean;
    onHover?: () => void;
    onSelect?: () => void;
}) {
    const { query, assistant, active = false, asEmbeddable, onHover, onSelect } = props;
    const language = useLanguage();
    const { siteSpaceId } = useCurrentContent();
    const getSearchLinkProps = useSearchLink();
    // Only AI search answers inside the search frame, so only it can continue the preview.
    const preview = useSearchAskPreview(query, {
        enabled: assistant.mode === 'search',
        asEmbeddable,
    });
    const previewText =
        preview?.state.type === 'answer' ? preview.state.answer.text || undefined : undefined;
    const previewLoading = preview !== null && !preview.done && !previewText;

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
            assistant.open(query);
        }
    );

    return (
        <SearchResultItem
            {...linkProps}
            active={active}
            onHover={onHover}
            action={tString(language, 'ask')}
            leadingIcon={previewLoading ? <AISearchIcon state="thinking" /> : assistant.icon}
            data-testid="search-ask-question"
            className="gutter-stable rounded-none! shrink-0 overflow-y-scroll border-t border-tint-subtle pl-6 pr-5"
        >
            {previewText ? (
                <div data-testid="search-ask-preview" className="flex flex-col gap-0.5">
                    <div className="text-xs font-semibold text-tint-subtle">
                        {t(language, 'ai_answer')}
                    </div>
                    <div className="line-clamp-2 animate-fade-in text-tint-strong">
                        {previewText}
                    </div>
                </div>
            ) : (
                <div className="line-clamp-1">
                    {t(language, 'ai_chat_ask_query', assistant.label, query)}
                </div>
            )}
        </SearchResultItem>
    );
}
