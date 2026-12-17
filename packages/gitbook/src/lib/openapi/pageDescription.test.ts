import { describe, expect, it } from 'bun:test';

import { getOpenAPIOperationDescription } from './pageDescription';

describe('#getOpenAPIOperationDescription', () => {
    it('prefers x-page-description over the description', () => {
        expect(
            getOpenAPIOperationDescription({
                description: 'Long description of the operation.',
                'x-page-description': '  Get a single   order\nby its ID. ',
            })
        ).toBe('Get a single order by its ID.');
    });

    it('uses the first paragraph of the description as plain text', () => {
        expect(
            getOpenAPIOperationDescription({
                description: [
                    '# Overview',
                    '',
                    'Returns the **order** with the given `id`,',
                    'see [orders](https://example.com/orders).',
                    '',
                    'Second paragraph.',
                ].join('\n'),
            })
        ).toBe('Returns the order with the given id, see orders.');
    });

    it('shortens long descriptions on a word boundary', () => {
        const description = getOpenAPIOperationDescription({
            description: 'word '.repeat(100),
        });
        expect(description).toBe(`${'word '.repeat(31).trim()}…`);
        expect(description?.length).toBeLessThanOrEqual(160);
    });

    it('only reads the start of long descriptions', () => {
        expect(
            getOpenAPIOperationDescription({
                description: `Returns an order.\n\n${'More details. '.repeat(1000)}`,
            })
        ).toBe('Returns an order.');
        expect(
            getOpenAPIOperationDescription({
                description: `\`\`\`\n${'x'.repeat(5000)}\n\`\`\`\n\nReturns an order.`,
            })
        ).toBeNull();
    });

    it('ignores a blank x-page-description', () => {
        expect(
            getOpenAPIOperationDescription({
                description: 'Returns an order.',
                'x-page-description': '   ',
            })
        ).toBe('Returns an order.');
    });

    it('returns null without a description', () => {
        expect(getOpenAPIOperationDescription({ summary: 'Get an order' })).toBeNull();
        expect(getOpenAPIOperationDescription({ description: '' })).toBeNull();
        expect(getOpenAPIOperationDescription({ description: '```\ncode\n```' })).toBeNull();
    });
});
