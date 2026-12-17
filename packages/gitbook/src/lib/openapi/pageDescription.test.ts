import { describe, expect, it } from 'bun:test';

import { getOpenAPIOperationDescription } from './pageDescription';

function text(value: string) {
    return { object: 'text', leaves: [{ object: 'leaf', text: value, marks: [] }] };
}

function block(type: string, nodes: object[]) {
    return { object: 'block', type, data: {}, nodes };
}

function descriptionDocument(...nodes: object[]) {
    return { object: 'document', data: {}, nodes };
}

describe('#getOpenAPIOperationDescription', () => {
    it('prefers x-page-description over the description', () => {
        expect(
            getOpenAPIOperationDescription({
                'x-gitbook-description-document': descriptionDocument(
                    block('paragraph', [text('Long description of the operation.')])
                ),
                'x-page-description': '  Get a single   order\nby its ID. ',
            })
        ).toBe('Get a single order by its ID.');
    });

    it('uses the first paragraph of the description as plain text', () => {
        expect(
            getOpenAPIOperationDescription({
                'x-gitbook-description-document': descriptionDocument(
                    block('heading-1', [text('Overview')]),
                    block('paragraph', [
                        text('Returns the order with the given id,\nsee '),
                        { object: 'inline', type: 'link', data: {}, nodes: [text('orders')] },
                        text('.'),
                    ]),
                    block('paragraph', [text('Second paragraph.')])
                ),
            })
        ).toBe('Returns the order with the given id, see orders.');
    });

    it('shortens long descriptions on a word boundary', () => {
        const description = getOpenAPIOperationDescription({
            'x-gitbook-description-document': descriptionDocument(
                block('paragraph', [text('word '.repeat(100))])
            ),
        });
        expect(description).toBe(`${'word '.repeat(31).trim()}…`);
        expect(description?.length).toBeLessThanOrEqual(160);
    });

    it('ignores a blank x-page-description', () => {
        expect(
            getOpenAPIOperationDescription({
                'x-gitbook-description-document': descriptionDocument(
                    block('paragraph', [text('Returns an order.')])
                ),
                'x-page-description': '   ',
            })
        ).toBe('Returns an order.');
    });

    it('returns null without a paragraph in the description', () => {
        expect(getOpenAPIOperationDescription({ summary: 'Get an order' })).toBeNull();
        expect(
            getOpenAPIOperationDescription({
                'x-gitbook-description-document': descriptionDocument(
                    block('code', [block('code-line', [text('code')])]),
                    block('paragraph', [text('  ')])
                ),
            })
        ).toBeNull();
    });
});
