import { describe, expect, it } from 'bun:test';

import { expandItemAlternatives, formatStreamItems } from './stream';

describe('formatStreamItems', () => {
    it('should write server-sent events', () => {
        expect(
            formatStreamItems({
                mediaType: 'text/event-stream; charset=utf-8',
                items: [
                    { event: 'add', data: 'one\ntwo' },
                    { data: { id: 1 }, retry: undefined },
                ],
            })
        ).toBe('event: add\ndata: one\ndata: two\n\ndata: {"id":1}');
    });

    it('should not write the items of other media types', () => {
        expect(formatStreamItems({ mediaType: 'multipart/mixed', items: [{}] })).toBeNull();
    });
});

describe('expandItemAlternatives', () => {
    it('should copy shared properties into each alternative', () => {
        const expanded = expandItemAlternatives({
            type: 'object',
            required: ['event'],
            properties: { event: { type: 'string' }, data: { type: 'string' } },
            oneOf: [
                { properties: { event: { const: 'ping' } } },
                { required: ['data'], properties: { event: { const: 'add' } } },
            ],
        });
        expect(expanded.oneOf).toEqual([
            {
                type: 'object',
                required: ['event'],
                properties: { event: { type: 'string', const: 'ping' }, data: { type: 'string' } },
            },
            {
                type: 'object',
                required: ['event', 'data'],
                properties: { event: { type: 'string', const: 'add' }, data: { type: 'string' } },
            },
        ]);
    });
});
