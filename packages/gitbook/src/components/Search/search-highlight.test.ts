import { describe, expect, it } from 'bun:test';

import { findHighlightMatches } from './search-highlight';

describe('findHighlightMatches', () => {
    it('prefers the full unquoted phrase when it appears verbatim', () => {
        const text = 'Track page views and Page popularity on every page.';
        const matches = findHighlightMatches(text, 'page popularity');
        expect(matches.map(({ start, end }) => text.slice(start, end))).toEqual([
            'Page popularity',
        ]);
    });

    it('falls back to individual terms when the unquoted phrase does not appear together', () => {
        const text = 'Rotate your API token before it expires. Never share a token.';
        const matches = findHighlightMatches(text, 'token rotation');
        expect(matches.map(({ start, end }) => text.slice(start, end))).toEqual(['token', 'token']);
    });

    it('respects quoted phrases alongside extra words and skips overlapping spans', () => {
        const text = 'Use real-time analytics for live metrics.';
        const matches = findHighlightMatches(text, '"real-time analytics" metrics');
        expect(matches.map(({ start, end }) => text.slice(start, end))).toEqual([
            'real-time analytics',
            'metrics',
        ]);
    });

    it('does not match across block separators and preserves exact CJK match spans', () => {
        const text = 'Wrap\0code and GitBook支持搜索功能';
        expect(
            findHighlightMatches(text, 'wrap code').map((m) => text.slice(m.start, m.end))
        ).toEqual(['Wrap', 'code']);
        expect(findHighlightMatches(text, '搜索').map((m) => text.slice(m.start, m.end))).toEqual([
            '搜索',
        ]);
    });
});
