import { describe, expect, it } from 'bun:test';

import { PDF_MAX_LIMIT, getPDFSearchParams } from './urls';

function parseLimit(query: string) {
    return getPDFSearchParams(new URLSearchParams(query)).limit;
}

describe('getPDFSearchParams', () => {
    it('defaults the limit to 100 pages', () => {
        expect(parseLimit('')).toBe(100);
    });

    it('accepts a positive integer limit up to the maximum', () => {
        expect(parseLimit('limit=1')).toBe(1);
        expect(parseLimit('limit=150')).toBe(150);
        expect(parseLimit(`limit=${PDF_MAX_LIMIT}`)).toBe(PDF_MAX_LIMIT);
    });

    it('caps a larger limit at the maximum', () => {
        expect(parseLimit(`limit=${PDF_MAX_LIMIT + 1}`)).toBe(PDF_MAX_LIMIT);
        expect(parseLimit('limit=999999')).toBe(PDF_MAX_LIMIT);
    });

    it.each([
        '-1',
        '-5',
        '0',
        'NaN',
        'abc',
        '',
        ' 50',
        '1.5',
        'Infinity',
        '1e5',
        '0x20',
        '050',
        '9007199254740993',
    ])('falls back to the default for limit=%p', (value) => {
        expect(parseLimit(`limit=${encodeURIComponent(value)}`)).toBe(100);
    });
});
