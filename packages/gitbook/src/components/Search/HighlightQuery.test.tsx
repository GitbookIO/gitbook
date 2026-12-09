import { describe, expect, it } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { HighlightQuery } from './HighlightQuery';

function highlighted(query: string, text: string) {
    const html = renderToStaticMarkup(<HighlightQuery query={query} text={text} highlight="hit" />);
    return Array.from(html.matchAll(/<span class="hit">([^<]*)<\/span>/g), (match) =>
        (match[1] ?? '').replaceAll('&#x27;', "'")
    );
}

describe('HighlightQuery', () => {
    const text = 'Page views · Page popularity: the relative popularity of pages';

    it('highlights each word of an unquoted query', () => {
        expect(highlighted('page popularity', text)).toEqual(['Page', 'popularity']);
    });

    it('highlights a quoted query as one phrase', () => {
        expect(highlighted('"page popularity"', text)).toEqual(['Page popularity']);
        expect(highlighted('“page popularity”', text)).toEqual(['Page popularity']);
    });

    it('highlights quoted phrases alongside unquoted words', () => {
        expect(highlighted('"page popularity" relative', text)).toEqual([
            'Page popularity',
            'relative',
        ]);
        expect(highlighted('page "page popularity"', 'Page popularity')).toEqual([
            'Page popularity',
        ]);
    });

    it('ignores empty quotes and preserves unmatched quotes and apostrophes', () => {
        expect(highlighted('""', text)).toEqual([]);
        expect(highlighted('"page popularity', text)).toEqual(['Page popularity']);
        expect(highlighted("don't", "Don't break apostrophes")).toEqual(["Don't"]);
    });
});
