'use client';

import * as React from 'react';
import * as zustand from 'zustand';

import {
    SEARCH_HIGHLIGHT_NAME,
    SEARCH_HIGHLIGHT_ROOT_ATTRIBUTE,
    clearSearchHighlight,
    findHighlightRanges,
    markSearchHighlightApplied,
    searchHighlightStore,
} from './search-highlight';

/**
 * Highlight matched search terms inside the opened page body using the CSS Custom Highlight API.
 */
export function SearchHighlight(props: { spaceId: string; pageId: string }) {
    const { spaceId, pageId } = props;
    const target = zustand.useStore(searchHighlightStore, (state) => state.target);

    React.useEffect(() => {
        if (
            typeof CSS === 'undefined' ||
            !('highlights' in CSS) ||
            typeof Highlight === 'undefined'
        ) {
            return;
        }

        if (!target) {
            CSS.highlights.delete(SEARCH_HIGHLIGHT_NAME);
            return;
        }

        if (target.spaceId !== spaceId || target.pageId !== pageId) {
            CSS.highlights.delete(SEARCH_HIGHLIGHT_NAME);
            if (target.applied) {
                clearSearchHighlight(target);
            }
            return;
        }

        const root = document.querySelector(`[${SEARCH_HIGHLIGHT_ROOT_ATTRIBUTE}]`);
        if (!root) {
            return;
        }

        markSearchHighlightApplied(target);

        let frame: number | null = null;
        const apply = () => {
            const ranges = findHighlightRanges(root, target.query);
            if (ranges.length > 0) {
                CSS.highlights.set(SEARCH_HIGHLIGHT_NAME, new Highlight(...ranges));
            } else {
                CSS.highlights.delete(SEARCH_HIGHLIGHT_NAME);
            }
        };

        const scheduleApply = () => {
            if (frame !== null) {
                return;
            }
            frame = requestAnimationFrame(() => {
                frame = null;
                apply();
            });
        };

        apply();

        let observer: MutationObserver | null = null;
        if (typeof MutationObserver !== 'undefined') {
            observer = new MutationObserver(scheduleApply);
            observer.observe(root, { childList: true, subtree: true });
        }

        return () => {
            if (frame !== null) {
                cancelAnimationFrame(frame);
            }
            observer?.disconnect();
            CSS.highlights.delete(SEARCH_HIGHLIGHT_NAME);
        };
    }, [target, spaceId, pageId]);

    return null;
}
