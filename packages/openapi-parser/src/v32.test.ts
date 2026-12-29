import { dereference } from '@scalar/openapi-parser';
import { describe, expect, it } from 'bun:test';

import { parseOpenAPI } from './parse';

async function parse(args: {
    document: object;
    rootURL?: string | null;
    files?: Record<string, object>;
}) {
    const { document, rootURL = null, files = {} } = args;
    const fetched: string[] = [];
    const { filesystem } = await parseOpenAPI({
        value: JSON.stringify({ info: { title: 'Test', version: '1' }, ...document }),
        rootURL,
        options: {
            fetch: async (url) => {
                fetched.push(url);
                const file = files[url];
                return new Response(JSON.stringify(file), { status: file ? 200 : 404 });
            },
        },
    });
    // oxlint-disable-next-line typescript/no-explicit-any -- the documents are only partly typed
    return { schema: dereference(filesystem).schema as any, fetched };
}

describe('$self', () => {
    const document = {
        openapi: '3.2.0',
        $self: 'https://api.example.com/v2/openapi.json',
        paths: {},
        components: {
            schemas: {
                Relative: { $ref: './pet.json' },
                Own: { $ref: 'https://api.example.com/v2/openapi.json#/components/schemas/Local' },
                Local: { type: 'string' },
            },
        },
    };
    const rootURL = 'https://cdn.example.com/raw/openapi.json';

    it('should be the base of relative references', async () => {
        const { schema, fetched } = await parse({
            document,
            rootURL,
            files: { 'https://api.example.com/v2/pet.json': { title: 'Canonical' } },
        });
        expect(schema.components.schemas.Relative.title).toBe('Canonical');
        expect(schema.components.schemas.Own.type).toBe('string');
        expect(fetched).toEqual(['https://api.example.com/v2/pet.json']);
    });

    it('should fall back to the files next to the document', async () => {
        const { schema } = await parse({
            document,
            rootURL,
            files: { 'https://cdn.example.com/raw/pet.json': { title: 'Copy' } },
        });
        expect(schema.components.schemas.Relative.title).toBe('Copy');
    });

    it('should only name the document when no file can be relative to it', async () => {
        const { schema, fetched } = await parse({
            document: {
                ...document,
                $self: 'urn:example:api',
                components: {
                    schemas: {
                        Relative: { $ref: './pet.json' },
                        Own: { $ref: 'urn:example:api#/components/schemas/Local' },
                        Local: { type: 'string' },
                    },
                },
            },
            rootURL,
            files: { 'https://cdn.example.com/raw/pet.json': { title: 'Next to the document' } },
        });
        expect(schema.components.schemas.Relative.title).toBe('Next to the document');
        expect(schema.components.schemas.Own.type).toBe('string');
        expect(fetched).toEqual(['https://cdn.example.com/raw/pet.json']);
    });

    it('should be ignored before OpenAPI 3.2', async () => {
        const { fetched } = await parse({ document: { ...document, openapi: '3.1.0' }, rootURL });
        expect(fetched).toContain('https://cdn.example.com/raw/pet.json');
    });
});

describe('security schemes referenced by URI', () => {
    it('should turn them into components', async () => {
        const { schema } = await parse({
            document: {
                openapi: '3.2.0',
                security: [{ 'https://auth.example.com/key.json': [] }],
                paths: {
                    '/pets': {
                        get: { security: [{ '#/components/securitySchemes/key': [] }] },
                        additionalOperations: { COPY: { security: [{ undeclared: [] }, {}] } },
                    },
                },
                components: { securitySchemes: { key: { type: 'http', scheme: 'basic' } } },
            },
            files: { 'https://auth.example.com/key.json': { type: 'http', scheme: 'bearer' } },
        });
        expect(schema.security).toEqual([{ 'key-2': [] }]);
        expect(schema.components.securitySchemes['key-2'].scheme).toBe('bearer');
        expect(schema.paths['/pets'].get.security).toEqual([{ key: [] }]);
        expect(schema.paths['/pets'].additionalOperations.COPY.security).toEqual([
            { undeclared: [] },
            {},
        ]);
    });
});
