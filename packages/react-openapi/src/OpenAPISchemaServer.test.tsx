import { describe, expect, it } from 'bun:test';
import { renderToReadableStream } from 'react-dom/server';

import { parseOpenAPI } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from './context';
import { OpenAPIRootSchema } from './OpenAPISchemaServer';
import { resolveOpenAPISchemas } from './schemas/resolveOpenAPISchemas';
import { translations } from './translations';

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

describe('OpenAPIRootSchema', () => {
    it('should stop at a self-reference behind a nullable union when expanded', async () => {
        const { filesystem } = await parseOpenAPI({
            value: JSON.stringify({
                openapi: '3.1.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: {},
                components: {
                    schemas: {
                        FilterClause: {
                            type: 'object',
                            properties: {
                                AND: {
                                    anyOf: [
                                        {
                                            type: 'array',
                                            items: { $ref: '#/components/schemas/FilterClause' },
                                        },
                                        { type: 'null' },
                                    ],
                                },
                            },
                        },
                    },
                },
            }),
            rootURL: 'memory://spec.json',
        });
        const resolved = await resolveOpenAPISchemas(filesystem, { schemas: ['FilterClause'] });
        const schema = resolved?.schemas[0]?.schema;
        if (!schema) {
            throw new Error('FilterClause not resolved');
        }

        const stream = await renderToReadableStream(
            <OpenAPIRootSchema schema={schema} context={context} />
        );
        const html = await new Response(stream).text();

        expect(html).toContain('AND');
    });
});

describe('enum values', () => {
    const renderEnum = async (schema: Record<string, unknown>) => {
        const stream = await renderToReadableStream(
            <OpenAPIRootSchema schema={{ type: 'string', ...schema }} context={context} />
        );
        return new Response(stream).text();
    };

    it('should render descriptions in the page', async () => {
        const html = await renderEnum({ 'x-enumDescriptions': { paid: 'Payment received' } });

        expect(html).toContain('Payment received');
        expect(html).not.toContain('data-collapsed');
    });

    it('should collapse a long list without dropping values', async () => {
        const values = Array.from({ length: 11 }, (_, index) => [`V${index}`, `Value ${index}`]);
        const html = await renderEnum({ 'x-enumDescriptions': Object.fromEntries(values) });

        expect(html).toContain('Value 10');
        expect(html.match(/data-collapsed/g)).toHaveLength(3);
    });

    it('should keep values without descriptions inline', async () => {
        const html = await renderEnum({ enum: ['buy', 'sell'] });

        expect(html).not.toContain('openapi-schema-enum-list');
    });
});
