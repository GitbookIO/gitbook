import { describe, expect, it } from 'bun:test';

import { splitQuery } from './splitQuery';

describe('splitQuery', () => {
    it('splits plain words and lowercases them', () => {
        expect(splitQuery('  Page   Popularity  ')).toEqual(['page', 'popularity']);
    });

    it('keeps straight and smart-quoted phrases ahead of individual words', () => {
        expect(splitQuery('metrics "real-time analytics"')).toEqual([
            'real-time analytics',
            'metrics',
        ]);
        expect(splitQuery('“page views” count')).toEqual(['page views', 'count']);
    });

    it('returns an empty list for blank or empty-quote input', () => {
        expect(splitQuery('   ')).toEqual([]);
        expect(splitQuery('"" “ ”')).toEqual([]);
    });
});
