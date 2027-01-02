import { describe, expect, it } from 'bun:test';
import { renderToReadableStream, renderToStaticMarkup } from 'react-dom/server';

import { type AnyObject, parseOpenAPI } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from './context';
import { generateSchemaExample } from './generateSchemaExample';
import { OpenAPIOperation } from './OpenAPIOperation';
import { OpenAPIRootSchema } from './OpenAPISchemaServer';
import { resolveOpenAPIOperation } from './resolveOpenAPIOperation';
import { OpenAPISchemas } from './schemas';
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

/** Render a `Root` schema and return its text, with a space between elements, and its example. */
async function renderRoot(Root: unknown, schemas: AnyObject = {}) {
    const { filesystem } = await parseOpenAPI({
        value: {
            openapi: '3.1.0',
            info: { title: 'Test', version: '1.0.0' },
            paths: {},
            components: { schemas: { Root, ...schemas } },
        },
        rootURL: null,
    });
    const data = await resolveOpenAPISchemas(filesystem, { schemas: ['Root'] });
    const schema = data?.schemas[0]?.schema;
    if (!data || !schema) {
        throw new Error('Root not resolved');
    }

    // Covers the generated example too, as the page renders both.
    renderToStaticMarkup(<OpenAPISchemas data={data} context={blockContext} />);

    const html = renderToStaticMarkup(<OpenAPIRootSchema schema={schema} context={context} />);
    return { text: toText(html), example: generateSchemaExample(schema) };
}

const blockContext = {
    icons: context.icons,
    expandAllModelSections: true,
    scalarRuntimeURL: '',
    specUrl: null,
    renderCodeBlock: ({ code }: { code: string }) => <pre>{code}</pre>,
    renderHeading: ({ title }: { title: string }) => <h2>{title}</h2>,
    renderDocument: () => null,
};

function toText(html: string) {
    return html
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function renderField(field: unknown, schemas?: AnyObject) {
    return renderRoot({ type: 'object', properties: { id: { type: 'string' }, field } }, schemas);
}

describe('boolean schemas', () => {
    it.each([
        ['a property', true, {}],
        ['items', { type: 'array', items: true }, { type: 'array', items: {} }],
        ['anyOf', { anyOf: [{ type: 'string' }, true] }, { anyOf: [{ type: 'string' }, {}] }],
        ['oneOf', { oneOf: [{ type: 'string' }, true] }, { oneOf: [{ type: 'string' }, {}] }],
        ['allOf', { allOf: [{ type: 'string' }, true] }, { allOf: [{ type: 'string' }, {}] }],
        ['a nullable union', { anyOf: [true, { type: 'null' }] }, { nullable: true }],
        [
            'additionalProperties',
            { type: 'object', additionalProperties: true },
            { type: 'object', additionalProperties: {} },
        ],
        [
            'nested additionalProperties',
            { type: 'object', additionalProperties: { type: 'array', items: true } },
            { type: 'object', additionalProperties: { type: 'array', items: {} } },
        ],
        [
            'patternProperties',
            { type: 'object', patternProperties: { '^a': true } },
            { type: 'object', patternProperties: { '^a': {} } },
        ],
        [
            'prefixItems',
            { type: 'array', prefixItems: [true, false], items: false },
            { type: 'array' },
        ],
    ])('should treat true like an empty schema in %s', async (_, schema, equivalent) => {
        expect(await renderField(schema)).toEqual(await renderField(equivalent));
    });

    it('should display true as any', async () => {
        expect((await renderField(true)).text).toContain('field any');
        expect((await renderField({ type: 'array', items: true })).text).toContain('field any[]');
    });

    it('should support a true component, directly and behind a $ref', async () => {
        expect((await renderRoot(true)).text).toBe('any Optional');
        expect(
            (await renderField({ $ref: '#/components/schemas/Anything' }, { Anything: true })).text
        ).toContain('field any');
    });

    it('should not display a false property', async () => {
        expect(await renderField(false)).toEqual({
            text: 'id string Optional',
            example: { id: 'text' },
        });
    });

    it('should ignore false in unions', async () => {
        const expected = await renderField({ anyOf: [{ type: 'string' }, { type: 'number' }] });
        expect(
            await renderField({ anyOf: [{ type: 'string' }, false, { type: 'number' }] })
        ).toEqual(expected);
        expect((await renderField({ type: 'array', items: { allOf: [false] } })).example).toEqual({
            id: 'text',
            field: [],
        });
    });

    it('should not display a property that a member of allOf forbids', async () => {
        const Entity = {
            type: 'object',
            properties: { id: { type: 'string' }, secret: { type: 'string' } },
        };
        const Base = { allOf: [{ $ref: '#/components/schemas/Entity' }] };
        const Public = { type: 'object', properties: { secret: false } };
        const schemas = { Entity, Base, Public };
        const refs = Object.keys(schemas).map((name) => ({ $ref: `#/components/schemas/${name}` }));

        const [entity, base, forbidden] = refs;
        for (const schema of [
            { allOf: [entity, forbidden] },
            { allOf: [forbidden, base] },
            { allOf: [base], properties: { secret: false } },
        ]) {
            const { text, example } = await renderRoot(schema, schemas);
            expect(text).toContain('id string');
            expect(text).not.toContain('secret');
            expect(example).toEqual({ id: 'text' });
        }
        expect((await renderRoot(base, schemas)).text).toContain('secret string');
    });

    it('should support a boolean schema in an operation', async () => {
        const { filesystem } = await parseOpenAPI({
            value: {
                openapi: '3.1.0',
                info: { title: 'Test', version: '1.0.0' },
                paths: {
                    '/test': {
                        post: {
                            parameters: [{ name: 'filter', in: 'query', schema: true }],
                            requestBody: {
                                content: {
                                    'application/json': { schema: { type: 'array', items: true } },
                                },
                            },
                            responses: {
                                200: {
                                    description: 'OK',
                                    headers: {
                                        'x-meta': { schema: { anyOf: [true, false] } },
                                    },
                                    content: {
                                        'application/json': {
                                            schema: false,
                                            example: { schema: true, properties: { id: false } },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
            rootURL: null,
        });
        const data = await resolveOpenAPIOperation(filesystem, { path: '/test', method: 'post' });
        if (!data) {
            throw new Error('Operation not resolved');
        }

        const html = renderToStaticMarkup(<OpenAPIOperation data={data} context={blockContext} />);
        const text = toText(html);
        expect(text).toContain('filter any');
        expect(text).toContain('Body any[]');
        expect(data.operation.responses?.['200']).toMatchObject({
            content: {
                'application/json': { example: { schema: true, properties: { id: false } } },
            },
        });
    });
});

describe('falsy values', () => {
    it.each([
        [{ type: 'integer', minimum: 0 }, 'field integer · min: 0 Optional'],
        [{ type: 'integer', maximum: 0 }, 'field integer · max: 0 Optional'],
        [{ type: 'array', items: { type: 'string' }, maxItems: 0 }, 'field string[] · max: 0'],
        [{ type: 'string', minLength: 0 }, 'field string Optional'],
        [{ type: 'array', items: { type: 'string' }, minItems: 0 }, 'field string[] Optional'],
        [{ const: false }, 'field const: false Optional'],
        [{ const: 0 }, 'field const: 0 Optional'],
        [{ const: '' }, 'field const: &quot;&quot; Optional'],
        [{ const: { a: 1 } }, 'field const: {&quot;a&quot;:1} Optional'],
        [{ const: 'aa' }, 'field const: aa Optional'],
    ])('should display %j', async (schema, expected) => {
        expect((await renderField(schema)).text).toContain(expected);
    });

    it('should use a falsy const as the discriminator value', async () => {
        const { text } = await renderRoot({
            discriminator: { propertyName: 'active' },
            oneOf: [false, true].map((value) => ({
                type: 'object',
                properties: { active: { const: value } },
            })),
        });
        expect(text).toContain('active Discriminator const: false');
        expect(text).toContain('active Discriminator const: true');
    });
});
