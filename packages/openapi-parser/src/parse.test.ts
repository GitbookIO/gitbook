import { describe, expect, it } from 'bun:test';
import vm from 'node:vm';

import { OpenAPIParseError } from './error';
import { parseOpenAPI } from './parse';

const spec = await Bun.file(new URL('./fixtures/recursive-spec.json', import.meta.url)).text();
const specV2 = await Bun.file(new URL('./fixtures/spec-v2.json', import.meta.url)).text();
const petstoreyaml = await Bun.file(new URL('./fixtures/petstore.yaml', import.meta.url)).text();
const petstoreInvalid = await Bun.file(
    new URL('./fixtures/petstore-invalid.json', import.meta.url)
).text();

const html = `<!DOCTYPE html><html lang="en"><head> <meta charset="utf-8"> <title>API Documentation</title> <base href="/api-docs/"> <meta name="viewport" content="width=device-width, initial-scale=1"> <link rel="icon" type="image/x-icon" href="favicon.ico"> <link rel="stylesheet" href="https://use.fontawesome.com/releases/v5.7.0/css/all.css" integrity="sha384-lZN37f5QGtY3VHgisS14W3ExzMWZxybE1SJSEsQp9S+oqd12jhcu+A56Ebc1zFSJ" crossorigin="anonymous"> <style>@import"https://fonts.googleapis.com/css2?family=Nunito:wght@200&display=swap";@charset "UTF-8";:root{--bs-blue:#0d6efd;--bs-indigo:#6610f2;--bs-purple:#6f42c1;--bs-pink:#d63384;--bs-red:#dc3545;--bs-orange:#fd7e14;--bs-yellow:#ffc107;--bs-green:#198754;--bs-teal:#20c997;--bs-cyan:#0dcaf0;--bs-black:#000;--bs-white:#fff;--bs-gray:#6c757d;--bs-gray-dark:#343a40;--bs-gray-100:#f8f9fa;--bs-gray-200:#e9ecef;--bs-gray-300:#dee2e6;--bs-gray-400:#ced4da;--bs-gray-500:#adb5bd;--bs-gray-600:#6c757d;--bs-gray-700:#495057;--bs-gray-800:#343a40;--bs-gray-900:#212529;--bs-primary:#0d6efd;--bs-secondary:#6c757d;--bs-success:#198754;--bs-info:#0dcaf0;--bs-warning:#ffc107;--bs-danger:#dc3545;--bs-light:#f8f9fa;--bs-dark:#212529;--bs-primary-rgb:13,110,253;--bs-secondary-rgb:108,117,125;--bs-success-rgb:25,135,84;--bs-info-rgb:13,202,240;--bs-warning-rgb:255,193,7;--bs-danger-rgb:220,53,69;--bs-light-rgb:248,249,250;--bs-dark-rgb:33,37,41;--bs-white-rgb:255,255,255;--bs-black-rgb:0,0,0;--bs-body-color-rgb:33,37,41;--bs-body-bg-rgb:255,255,255;--bs-font-sans-serif:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue","Noto Sans","Liberation Sans",Arial,sans-serif,"Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol","Noto Color Emoji";--bs-font-monospace:SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono","Courier New",monospace;--bs-gradient:linear-gradient(180deg, rgba(255, 255, 255, .15), rgba(255, 255, 255, 0));--bs-body-font-family:var(--bs-font-sans-serif);--bs-body-font-size:1rem;--bs-body-font-weight:400;--bs-body-line-height:1.5;--bs-body-color:#212529;--bs-body-bg:#fff;--bs-border-width:1px;--bs-border-style:solid;--bs-border-color:#dee2e6;--bs-border-color-translucent:rgba(0, 0, 0, .175);--bs-border-radius:.375rem;--bs-border-radius-sm:.25rem;--bs-border-radius-lg:.5rem;--bs-border-radius-xl:1rem;--bs-border-radius-2xl:2rem;--bs-border-radius-pill:50rem;--bs-link-color:#0d6efd;--bs-link-hover-color:#0a58ca;--bs-code-color:#d63384;--bs-highlight-bg:#fff3cd}*,:after,:before{box-sizing:border-box}@media (prefers-reduced-motion:no-preference){:root{scroll-behavior:smooth}}body{margin:0;font-family:var(--bs-body-font-family);font-size:var(--bs-body-font-size);font-weight:var(--bs-body-font-weight);line-height:var(--bs-body-line-height);color:var(--bs-body-color);text-align:var(--bs-body-text-align);background-color:var(--bs-body-bg);-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent}:root{--primaryColor1:#373e3e;--primaryColor2:#373e3e;--white:#ffffff;--lightGrey:#F8F9F9;--grey:#F8F9F9;--darkGrey:#6c757d;--black:black}*{box-sizing:border-box}body{font-family:Nunito,sans-serif;background-color:var(--grey);margin:5px auto}</style><link rel="stylesheet" href="styles.css" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="styles.css"></noscript></head> <body> <app-root></app-root> <script> parent.postMessage(location.hash, location.origin); </script> <script src="runtime.js" type="module"></script><script src="polyfills.js" type="module"></script><script src="scripts.js" defer></script><script src="main.js" type="module"></script> <script type="text/javascript" src="/_Incapsula_Resource?SWJIYLWA=719d34d31c8e3a6e6fffd425f7e032f3&ns=2&cb=242625292" async></script></body></html>`;

describe('#parseOpenAPI', () => {
    it(
        'parses a recursive OpenAPI document',
        async () => {
            const result = await parseOpenAPI({
                value: spec,
                rootURL: null,
            });
            // Ensure the structure returned is not recursive (not dereferenced).
            JSON.stringify(result.filesystem);
        },
        { timeout: 30_000 }
    );

    it('parses a swagger v2', async () => {
        const result = await parseOpenAPI({
            value: specV2,
            rootURL: null,
        });
        // Ensure the structure returned is not recursive (not dereferenced).
        JSON.stringify(result.filesystem);
    });

    it('throws an error for invalid OpenAPI document', async () => {
        expect.assertions(1);
        try {
            await parseOpenAPI({
                value: html,
                rootURL: null,
            });
        } catch (error) {
            if (error instanceof OpenAPIParseError) {
                expect(error.message).toContain(
                    'Can’t find supported Swagger/OpenAPI version in the provided document, version must be a string.'
                );
            }
        }
    });

    it('allows a document yaml', async () => {
        const result = await parseOpenAPI({
            value: petstoreyaml,
            rootURL: null,
        });
        // Ensure the structure returned is not recursive (not dereferenced).
        JSON.stringify(result.filesystem);
    });

    it('allows a document with errors', async () => {
        const result = await parseOpenAPI({
            value: petstoreInvalid,
            rootURL: null,
        });
        // Ensure the structure returned is not recursive (not dereferenced).
        JSON.stringify(result.filesystem);
        expect(result.errors).toHaveLength(1);
    });

    it('reports an unresolved reference where each $ref to it is written', async () => {
        const result = await parseOpenAPI({
            value: [
                'openapi: 3.0.3',
                'info:',
                '  title: T',
                '  version: 1.0.0',
                'paths: {}',
                'components:',
                '  schemas:',
                '    Pet:',
                '      properties:',
                '        owner:',
                "          $ref: '#/components/schemas/Owner'",
                '    Order:',
                '      properties:',
                '        customer:',
                "          $ref: '#/components/schemas/Owner'",
                '    Tag:',
                '      properties:',
                '        parent:',
                "          $ref: '#/components/schemas/Group'",
            ].join('\n'),
            rootURL: null,
        });
        // The second place of `Owner` comes after the other missing target.
        expect(result.errors.map((error) => error.path)).toEqual([
            '/components/schemas/Pet/properties/owner/$ref',
            '/components/schemas/Tag/properties/parent/$ref',
            '/components/schemas/Order/properties/customer/$ref',
        ]);
    });

    it('leaves the unresolved references of a Swagger 2.0 document without a path', async () => {
        const result = await parseOpenAPI({
            value: [
                "swagger: '2.0'",
                'info:',
                '  title: T',
                '  version: 1.0.0',
                'paths: {}',
                'definitions:',
                '  Pet:',
                '    properties:',
                '      owner:',
                "        $ref: '#/definitions/Owner'",
            ].join('\n'),
            rootURL: null,
        });
        expect(result.errors.map((error) => error.path)).toEqual([undefined]);
    });

    it('reports the errors of a Swagger 2.0 document without a path', async () => {
        const result = await parseOpenAPI({
            value: [
                "swagger: '2.0'",
                'info:',
                '  title: T',
                '  version: 1.0.0',
                'paths:',
                '  /pets:',
                '    get:',
                '      responses:',
                "        '200':",
                '          schema:',
                '            type: string',
            ].join('\n'),
            rootURL: null,
        });
        expect(result.errors.map((error) => [error.message, error.path])).toEqual([
            ["must have required property 'description'", undefined],
        ]);
    });

    it.each([
        ['YAML 1.0', 'openapi: 3.0.3\ninfo:\n  title: T\n  version: 1.0\npaths: {}\n', '1.0'],
        [
            'a pre-release',
            'openapi: 3.0.3\ninfo:\n  title: T\n  version: 0.0.1-beta\npaths: {}\n',
            '0.0.1-beta',
        ],
        [
            'a quoted 0.1.0',
            'openapi: 3.0.3\ninfo:\n  title: T\n  version: "0.1.0"\npaths: {}\n',
            '0.1.0',
        ],
        ['no version', 'openapi: 3.0.3\ninfo:\n  title: T\npaths: {}\n', null],
        [
            'JSON 1.10',
            '{"openapi": "3.0.3", "info": {"title": "T", "version": 1.10}, "paths": {}}',
            '1.10',
        ],
        [
            'Swagger 2.0 YAML 1.0',
            'swagger: "2.0"\ninfo:\n  title: T\n  version: 1.0\npaths: {}\n',
            '1.0',
        ],
    ])('returns info.version as written for %s', async (_, value, expected) => {
        const result = await parseOpenAPI({ value, rootURL: null });
        expect(result.infoVersion).toBe(expected);
    });

    it('validates OpenAPI 3.2 schema objects as schemas', async () => {
        const result = await parseOpenAPI({ value: specV32(), rootURL: null });
        expect(result.errors).toEqual([]);
    });

    it('reports a 3.2 parameter missing `in`', async () => {
        const result = await parseOpenAPI({
            value: specV32({ name: 'id', required: true, schema: { type: 'string' } }),
            rootURL: null,
        });
        expect(result.errors.map((error) => error.message)).toContain(
            "must have required property 'in'"
        );
    });

    it('loads external references with the provided fetch', async () => {
        const urls: string[] = [];
        await parseOpenAPI({
            value: {
                openapi: '3.0.3',
                info: { title: 'Test', version: '1.0.0' },
                paths: {},
                components: {
                    schemas: {
                        Absolute: { $ref: 'https://example.com/absolute.json' },
                        Relative: { $ref: './relative.json' },
                    },
                },
            },
            rootURL: 'https://example.com/openapi.json',
            options: {
                fetch: async (url) => {
                    urls.push(url);
                    return new Response('{"type":"object"}');
                },
            },
        });

        expect(urls.sort()).toEqual([
            'https://example.com/absolute.json',
            'https://example.com/relative.json',
        ]);
    });

    it('resolves relative references against the folder of the referencing document', async () => {
        const urls: string[] = [];
        await parseOpenAPI({
            value: {
                openapi: '3.0.3',
                info: { title: 'Test', version: '1.0.0' },
                paths: {},
                components: {
                    schemas: {
                        Pet: { $ref: './schemas/pet.json' },
                    },
                },
            },
            rootURL: 'https://example.com/api/openapi.json',
            options: {
                fetch: async (url) => {
                    urls.push(url);
                    return new Response(
                        url.endsWith('/pet.json')
                            ? '{"type":"object","properties":{"tag":{"$ref":"./tag.json"}}}'
                            : '{"type":"object"}'
                    );
                },
            },
        });

        expect(urls).toEqual([
            'https://example.com/api/schemas/pet.json',
            'https://example.com/api/schemas/tag.json',
        ]);
    });

    it('preserves absolute reference URLs and fetches trailing-newline refs', async () => {
        const urls: string[] = [];
        const { filesystem } = await parseOpenAPI({
            value: {
                openapi: '3.0.3',
                info: { title: 'Test', version: '1.0.0' },
                paths: {},
                components: {
                    schemas: {
                        Verbatim: { $ref: 'https://EXAMPLE.com:443/Pet\u00A0' },
                        TrailingNewline: { $ref: 'https://example.com/newline.json\n' },
                    },
                },
            },
            rootURL: null,
            options: {
                fetch: async (url) => {
                    urls.push(url);
                    return new Response('{"type":"object"}');
                },
            },
        });

        expect(urls.toSorted()).toEqual([
            'https://EXAMPLE.com:443/Pet\u00A0',
            'https://example.com/newline.json\n',
        ]);
        const bundled = filesystem[0]?.specification as { 'x-ext'?: Record<string, unknown> };
        expect(Object.values(bundled['x-ext'] ?? {})).toEqual([
            { type: 'object' },
            { type: 'object' },
        ]);
    });

    it('stops loading external references after 40 requests', async () => {
        const schemas: Record<string, { $ref: string }> = {};
        for (let i = 1; i <= 30; i++) {
            schemas[`Absolute${i}`] = { $ref: `https://example.com/absolute-${i}.json` };
            schemas[`Relative${i}`] = { $ref: `./relative-${i}.json` };
        }
        const urls: string[] = [];
        const { filesystem } = await parseOpenAPI({
            value: {
                openapi: '3.0.3',
                info: { title: 'Test', version: '1.0.0' },
                paths: {},
                components: { schemas },
            },
            rootURL: 'https://example.com/openapi.json',
            options: {
                fetch: async (url) => {
                    urls.push(url);
                    return new Response('{"type":"object"}');
                },
            },
        });

        expect(urls).toHaveLength(40);
        const bundled = filesystem[0]?.specification as { 'x-ext'?: Record<string, unknown> };
        expect(Object.keys(bundled['x-ext'] ?? {})).toHaveLength(40);
    });

    it('only loads external references over HTTP(S)', async () => {
        const cases: { rootURL: string | null; expected: string[] }[] = [
            { rootURL: null, expected: [] },
            {
                rootURL: 'https://example.com/openapi.json',
                expected: ['https://example.com/passwd'],
            },
            { rootURL: 'file:///etc/openapi.yaml', expected: [] },
        ];

        await Promise.all(
            cases.map(async (testCase) => {
                const urls: string[] = [];
                await parseOpenAPI({
                    value: {
                        openapi: '3.0.3',
                        info: { title: 'Test', version: '1.0.0' },
                        paths: {},
                        components: {
                            schemas: {
                                File: { $ref: 'file:///etc/passwd' },
                                Data: { $ref: 'data:application/json,{}' },
                                Script: { $ref: 'javascript:alert(1)' },
                                Ftp: { $ref: 'ftp://example.com/schema.json' },
                                Relative: { $ref: './passwd' },
                            },
                        },
                    },
                    rootURL: testCase.rootURL,
                    options: {
                        fetch: async (url) => {
                            urls.push(url);
                            return new Response('{"type":"object"}');
                        },
                    },
                });

                expect(urls).toEqual(testCase.expected);
            })
        );
    });

    it('parses without validating where code generation is disallowed', async () => {
        const build = await Bun.build({
            entrypoints: [new URL('./index.ts', import.meta.url).pathname],
            format: 'cjs',
        });
        const [output] = build.outputs;
        if (!output) {
            throw new Error('Expected bundle output');
        }
        const errorLogs: unknown[] = [];
        const context = vm.createContext(
            {
                module: { exports: {} },
                console: { ...console, error: (...args: unknown[]) => errorLogs.push(args) },
                fetch,
                structuredClone,
                URL,
            },
            { codeGeneration: { strings: false } }
        );
        vm.runInContext(await output.text(), context);
        const sandboxed: typeof import('./index') = context.module.exports;

        await Promise.all(
            [
                'openapi: 3.0.3\ninfo:\n  title: T\n  version: 1.0\npaths: {}\n',
                'openapi: 3.1.0\ninfo:\n  title: T\n  version: 1.0\npaths: {}\n',
                'swagger: "2.0"\ninfo:\n  title: T\n  version: 1.0\npaths: {}\n',
            ].map(async (value) => {
                const result = await sandboxed.parseOpenAPI({ value, rootURL: null });
                expect(result.errors).toEqual([]);
                expect(result.infoVersion).toBe('1.0');
            })
        );
        const objectResult = await sandboxed.parseOpenAPI({
            value: { openapi: '3.0.3', info: { title: 'T', version: 12 }, paths: {} },
            rootURL: null,
        });
        expect(objectResult.errors).toEqual([]);
        expect(objectResult.infoVersion).toBeNull();
        expect(errorLogs).toEqual([]);
    });
});

function specV32(
    idParameter: object = {
        name: 'id',
        in: 'path',
        required: true,
        schema: { type: 'string', minLength: 1 },
    }
) {
    return {
        openapi: '3.2.0',
        info: { title: 'Users', version: '1.0.0' },
        paths: {
            '/users/{id}': {
                get: {
                    parameters: [
                        idParameter,
                        {
                            name: 'role',
                            in: 'query',
                            schema: { $ref: '#/components/schemas/Role' },
                        },
                    ],
                    responses: {
                        '200': {
                            description: 'OK',
                            content: {
                                'application/json': {
                                    schema: { $ref: '#/components/schemas/User' },
                                },
                            },
                        },
                    },
                },
            },
        },
        components: {
            schemas: {
                Role: { type: 'string', minLength: 1 },
                User: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', minLength: 1 },
                        role: { $ref: '#/components/schemas/Role' },
                    },
                },
            },
        },
    };
}
