import { describe, expect, it } from 'bun:test';

import { resolveFirstExample } from '../utils';
import { resolveExampleValue } from './example-value';

describe('resolveExampleValue', () => {
    const example = { dataValue: { name: 'Rex' }, serializedValue: 'name\nRex' };

    it('should use the data for JSON and forms', () => {
        for (const mediaType of [
            'application/json',
            'application/problem+json; charset=utf-8',
            'application/x-www-form-urlencoded',
            'multipart/form-data',
        ]) {
            expect(resolveExampleValue({ example, mediaType })).toEqual({
                value: { name: 'Rex' },
                isSerialized: false,
            });
        }
    });

    it('should use the serialized value for other media types, or without data', () => {
        const serialized = { value: 'name\nRex', isSerialized: true };
        expect(resolveExampleValue({ example, mediaType: 'text/csv' })).toEqual(serialized);
        expect(
            resolveExampleValue({
                example: { serializedValue: 'name\nRex' },
                mediaType: 'application/json',
            })
        ).toEqual(serialized);
    });

    it('should write the items of a stream', () => {
        expect(
            resolveExampleValue({
                example: { dataValue: [{ a: 1 }, { a: 2 }] },
                mediaType: 'application/jsonl',
            })
        ).toEqual({ value: '{"a":1}\n{"a":2}', isSerialized: true });
    });

    it('should keep falsy values', () => {
        expect(resolveExampleValue({ example: { dataValue: false } }).value).toBe(false);
        expect(resolveExampleValue({ example: { value: 0 } }).value).toBe(0);
    });
});

describe('resolveFirstExample', () => {
    it('should read the value of the Example Objects of a parameter', () => {
        expect(resolveFirstExample({ examples: { on: { value: 'hello' } } })).toBe('hello');
        expect(resolveFirstExample({ examples: { on: { dataValue: 'hello' } } })).toBe('hello');
    });

    it('should keep the raw examples of a schema', () => {
        expect(resolveFirstExample({ examples: [{ value: 'hello' }] })).toBe('{"value":"hello"}');
    });
});
