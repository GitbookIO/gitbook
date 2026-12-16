import * as zustand from 'zustand';

import { QUERY_QUOTE_REGEX, splitQuery } from './splitQuery';

export const SEARCH_HIGHLIGHT_NAME = 'search';
export const SEARCH_HIGHLIGHT_ROOT_ATTRIBUTE = 'data-search-highlight-root';

const MAX_HIGHLIGHT_RANGES = 200;
const SKIP_SELECTOR =
    'nav, button, script, style, noscript, template, input, textarea, select, [aria-hidden="true"]';
const BLOCK_SELECTOR =
    'p, li, h1, h2, h3, h4, h5, h6, td, th, blockquote, pre, div, section, article, dt, dd, figcaption';

export type SearchHighlightTarget = {
    query: string;
    spaceId: string;
    pageId: string;
    applied: boolean;
};

export const searchHighlightStore = zustand.create<{
    target: SearchHighlightTarget | null;
}>(() => ({
    target: null,
}));

export function setSearchHighlight(target: { query: string; spaceId: string; pageId: string }) {
    const trimmed = target.query.trim();
    if (!trimmed) {
        searchHighlightStore.setState({ target: null });
        return;
    }

    searchHighlightStore.setState({
        target: {
            query: trimmed,
            spaceId: target.spaceId,
            pageId: target.pageId,
            applied: false,
        },
    });
}

export function markSearchHighlightApplied(target: SearchHighlightTarget) {
    if (searchHighlightStore.getState().target === target && !target.applied) {
        target.applied = true;
    }
}

export function clearSearchHighlight(target?: SearchHighlightTarget) {
    if (target && searchHighlightStore.getState().target !== target) {
        return;
    }

    searchHighlightStore.setState({ target: null });
}

export type TextMatchRange = {
    start: number;
    end: number;
};

/**
 * Find non-overlapping case-insensitive match spans for a search query in plain text.
 * Prefers the full unquoted query as a phrase when it appears verbatim.
 */
export function findHighlightMatches(text: string, query: string): TextMatchRange[] {
    const terms = splitQuery(query);
    if (terms.length === 0 || text.length === 0) {
        return [];
    }

    const lowerText = text.toLowerCase();
    let targets = terms;
    if (terms.length > 1 && !QUERY_QUOTE_REGEX.test(query)) {
        const phrase = query.trim().replace(/\s+/g, ' ').toLowerCase();
        if (lowerText.includes(phrase)) {
            targets = [phrase];
        }
    }

    const uniqueTargets = Array.from(new Set(targets));
    const candidates: TextMatchRange[] = [];
    for (const term of uniqueTargets) {
        let from = 0;
        while (from < lowerText.length) {
            const start = lowerText.indexOf(term, from);
            if (start === -1) {
                break;
            }
            candidates.push({ start, end: start + term.length });
            from = start + term.length;
            if (candidates.length >= MAX_HIGHLIGHT_RANGES * 2) {
                break;
            }
        }
    }

    candidates.sort((a, b) => {
        if (a.start !== b.start) {
            return a.start - b.start;
        }
        return b.end - a.end;
    });

    const matches: TextMatchRange[] = [];
    let lastEnd = -1;
    for (const candidate of candidates) {
        if (candidate.start < lastEnd) {
            continue;
        }
        matches.push(candidate);
        lastEnd = candidate.end;
        if (matches.length >= MAX_HIGHLIGHT_RANGES) {
            break;
        }
    }

    return matches;
}

type TextSegment = {
    node: Text;
    start: number;
    end: number;
};

/**
 * Build DOM Ranges for search query matches inside `root`, skipping chrome elements and
 * preventing matches from crossing block boundaries.
 */
export function findHighlightRanges(root: Element, query: string): Range[] {
    const doc = root.ownerDocument;
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const segments: TextSegment[] = [];
    const parts: string[] = [];
    let offset = 0;
    let previousBlock: Element | null = null;

    let current = walker.nextNode();
    while (current) {
        const textNode = current as Text;
        const parent = textNode.parentElement;
        if (textNode.data.length > 0 && parent && !parent.closest(SKIP_SELECTOR)) {
            const block = parent.closest(BLOCK_SELECTOR) ?? root;
            if (segments.length > 0 && block !== previousBlock) {
                parts.push('\0');
                offset += 1;
            }
            const start = offset;
            const end = start + textNode.data.length;
            segments.push({ node: textNode, start, end });
            parts.push(textNode.data);
            offset = end;
            previousBlock = block;
        }
        current = walker.nextNode();
    }

    if (segments.length === 0) {
        return [];
    }

    const matches = findHighlightMatches(parts.join(''), query);
    if (matches.length === 0) {
        return [];
    }

    const ranges: Range[] = [];
    let segmentIndex = 0;

    for (const match of matches) {
        while (segmentIndex < segments.length && segments[segmentIndex]!.end <= match.start) {
            segmentIndex += 1;
        }
        const startSegment = segments[segmentIndex];
        if (!startSegment) {
            break;
        }

        let endIndex = segmentIndex;
        while (endIndex < segments.length && segments[endIndex]!.end < match.end) {
            endIndex += 1;
        }
        const endSegment = segments[endIndex];
        if (!endSegment) {
            break;
        }

        const range = doc.createRange();
        range.setStart(startSegment.node, match.start - startSegment.start);
        range.setEnd(endSegment.node, match.end - endSegment.start);
        ranges.push(range);
    }

    return ranges;
}
