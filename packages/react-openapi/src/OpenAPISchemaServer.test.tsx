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

/** Render the `Root` schema expanded, and return its text with a separator between elements. */
async function renderRootText({
    schemas,
    openapi = '3.1.0',
}: {
    schemas: Record<string, unknown>;
    openapi?: string;
}) {
    const { filesystem } = await parseOpenAPI({
        value: {
            openapi,
            info: { title: 'Test', version: '1.0.0' },
            paths: {},
            components: { schemas },
        },
        rootURL: null,
    });
    const resolved = await resolveOpenAPISchemas(filesystem, { schemas: ['Root'] });
    const schema = resolved?.schemas[0]?.schema;
    if (!schema) {
        throw new Error('Root not resolved');
    }
    const stream = await renderToReadableStream(
        <OpenAPIRootSchema schema={schema} context={context} />
    );
    const html = await new Response(stream).text();
    return html
        .replace(/<!--.*?-->/g, '')
        .split(/<[^>]+>/)
        .map((text) => text.trim())
        .filter(Boolean)
        .join(' | ');
}

const string = { type: 'string' };

describe('OpenAPIRootSchema', () => {
    describe.each(['3.0.3', '3.1.0'])('properties next to alternatives in %s', (openapi) => {
        const properties = { email: string, phone: string, name: string };
        const fields =
            'email | string | Optional | phone | string | Optional | name | string | Required';

        it.each(['anyOf', 'oneOf'])(
            'should show the properties, then what each %s alternative requires',
            async (key) => {
                const contact = {
                    type: 'object',
                    properties,
                    required: ['name'],
                    [key]: [{ required: ['email'] }, { type: 'object', required: ['phone'] }],
                };
                const expected = `${fields} | email | Required | or | phone | Required`;

                expect(await renderRootText({ openapi, schemas: { Root: contact } })).toBe(
                    expected
                );
                for (const field of [contact, { type: 'array', items: contact }]) {
                    const nested = { type: 'object', properties: { contact: field } };
                    expect(await renderRootText({ openapi, schemas: { Root: nested } })).toEndWith(
                        ` | ${expected}`
                    );
                }
            }
        );

        it('should show the properties before alternatives that add some', async () => {
            const text = await renderRootText({
                openapi,
                schemas: {
                    Root: {
                        type: 'object',
                        properties: { role: string },
                        anyOf: ['teams', 'users'].map((name) => ({
                            type: 'object',
                            properties: { [name]: string },
                        })),
                    },
                },
            });

            expect(text).toBe(
                [
                    'role | string | Optional',
                    'object | Optional | Hide properties | teams | string | Optional | or',
                    'object | Optional | Hide properties | users | string | Optional',
                ].join(' | ')
            );
        });
    });

    it('should not show twice a property repeated by every alternative', async () => {
        const text = await renderRootText({
            schemas: {
                Root: {
                    type: 'object',
                    properties: { kind: string, id: string },
                    oneOf: [
                        { type: 'object', properties: { kind: { const: 'a' }, a: string } },
                        { type: 'object', properties: { kind: { const: 'b' }, b: string } },
                    ],
                },
            },
        });

        expect(text).toStartWith('id | string | Optional | object | Optional');
        expect(text.match(/kind/g)).toHaveLength(2);
    });

    it('should show the properties of allOf before the alternatives', async () => {
        const text = await renderRootText({
            schemas: {
                Base: { type: 'object', properties: { id: string } },
                Root: {
                    allOf: [{ $ref: '#/components/schemas/Base' }],
                    properties: { name: string },
                    oneOf: [{ required: ['id'] }, { required: ['name'] }],
                },
            },
        });

        expect(text).toBe(
            'id | string | Optional | name | string | Optional | id | Required | or | name | Required'
        );
    });

    it('should keep the description of an alternative that only lists required properties', async () => {
        const text = await renderRootText({
            schemas: {
                Root: {
                    type: 'object',
                    properties: { email: string, phone: string },
                    anyOf: [
                        { description: 'By email', required: ['email'] },
                        { description: 'By phone', required: ['phone'] },
                    ],
                },
            },
        });

        expect(text).toEndWith('By email | email | Required | or | By phone | phone | Required');
    });

    it('should stop at a self-reference in the properties next to alternatives', async () => {
        const text = await renderRootText({
            schemas: {
                Root: {
                    type: 'object',
                    properties: {
                        parent: { $ref: '#/components/schemas/Root' },
                        children: { type: 'array', items: { $ref: '#/components/schemas/Root' } },
                    },
                    anyOf: [{ required: ['parent'] }, { required: ['children'] }],
                },
            },
        });

        expect(text).toContain('Circular reference');
        expect(text).toEndWith('parent | Required | or | children | Required');
    });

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
