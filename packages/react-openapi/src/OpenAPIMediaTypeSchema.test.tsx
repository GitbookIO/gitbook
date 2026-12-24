import { describe, expect, it } from 'bun:test';
import { renderToReadableStream } from 'react-dom/server';

import type { OpenAPIClientContext } from './context';
import { OpenAPIMediaTypeSchema } from './OpenAPIMediaTypeSchema';
import { translations } from './translations';
import type { OpenAPIMediaTypeWithItems } from './types';

const context: OpenAPIClientContext = {
    translation: translations.en,
    icons: {
        chevronDown: null,
        chevronRight: null,
        plus: null,
        copy: null,
        check: null,
        lock: null,
        mcp: null,
        hashtag: null,
    },
    expandAllModelSections: true,
    scalarRuntimeURL: '',
    $$isClientContext$$: true,
};

async function render(mediaType: OpenAPIMediaTypeWithItems) {
    return new Response(
        await renderToReadableStream(
            <OpenAPIMediaTypeSchema mediaType={mediaType} context={context} />
        )
    ).text();
}

describe('OpenAPIMediaTypeSchema', () => {
    it('should show the items of a stream and the JSON document they hold', async () => {
        const html = await render({
            itemSchema: {
                type: 'object',
                properties: {
                    data: {
                        type: 'string',
                        contentSchema: {
                            type: 'object',
                            properties: { delta: { type: 'string' } },
                        },
                    },
                },
            },
        });
        expect(html).toContain('Each item');
        expect(html).toContain('delta');
    });

    it('should not mention items without an item schema', async () => {
        expect(await render({ schema: { type: 'string' } })).not.toContain('Each item');
    });
});
