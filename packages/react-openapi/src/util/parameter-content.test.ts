import { describe, expect, it } from 'bun:test';

import { generateEncodedParameterContent } from './parameter-content';

describe('generateEncodedParameterContent', () => {
    it('should write a form as a query string', () => {
        expect(
            generateEncodedParameterContent({
                content: {
                    'application/x-www-form-urlencoded': { example: { term: 'a b', page: 2 } },
                },
            })
        ).toBe('term=a+b&page=2');
    });

    it('should encode JSON, but not a serialized example', () => {
        const encoded = '%7B%22a%22%3A1%7D';
        expect(
            generateEncodedParameterContent({
                content: { 'application/json': { example: { a: 1 } } },
            })
        ).toBe(encoded);
        expect(
            generateEncodedParameterContent({
                content: { 'application/json': { examples: { a: { serializedValue: encoded } } } },
            })
        ).toBe(encoded);
    });

    it('should ignore a parameter without a content', () => {
        expect(generateEncodedParameterContent({ schema: { type: 'string' } })).toBeUndefined();
    });
});
