import { describe, expect, it } from 'bun:test';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import { translations } from '../translations';
import type { OpenAPIOperationData } from '../types';
import { buildTryItOperation } from './buildTryItOperation';
import {
    type TryItValues,
    authKey,
    buildTryItRequest,
    maskSecrets,
    toCodeSampleInput,
    toProxyRequest,
} from './request';
import { type TryItStreamEvent, createStreamParser, getStreamKind } from './response';
import {
    getFields,
    getInputKind,
    getMapSchema,
    getVariantLabel,
    getVariants,
    pickVariant,
    switchVariant,
} from './schema';
import { checkValue, findMissing, findMissingFields } from './validation';
import { setIn, toScalarValue } from './values';

const context = { translation: translations.en };

function operationData(overrides: Partial<OpenAPIOperationData> = {}): OpenAPIOperationData {
    return {
        path: '/pets/{petId}',
        method: 'post',
        servers: [
            { url: 'https://{region}.example.com/v1/', variables: { region: { default: 'eu' } } },
        ],
        securities: [
            ['bearer', { type: 'http', scheme: 'bearer' }],
            ['key', { type: 'apiKey', name: 'api_key', in: 'query' }],
        ],
        operation: {
            security: [{ bearer: [] }, { key: [] }],
            parameters: [
                { name: 'petId', in: 'path', schema: { type: 'string' }, example: '42' },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
                {
                    name: 'sort',
                    in: 'query',
                    required: true,
                    schema: { type: 'string', enum: ['asc', 'desc'] },
                },
                { name: 'X-Trace', in: 'header', schema: { type: 'string' } },
            ],
            requestBody: {
                required: true,
                content: {
                    'application/json': {
                        schema: {
                            type: 'object',
                            required: ['name'],
                            properties: { name: { type: 'string', example: 'Rex' } },
                        },
                    },
                    'multipart/form-data': {
                        schema: {
                            type: 'object',
                            required: ['photo'],
                            properties: {
                                caption: { type: 'string' },
                                photo: { type: 'string', format: 'binary' },
                                id: { type: 'string', readOnly: true },
                            },
                        },
                    },
                },
            },
            responses: {},
        },
        ...overrides,
    } as OpenAPIOperationData;
}

function build(data: OpenAPIOperationData) {
    return buildTryItOperation({ data, context });
}

function values(args: {
    data: OpenAPIOperationData;
    overrides?: Partial<TryItValues>;
}): TryItValues {
    const { data, overrides } = args;
    return {
        server: data.servers[0],
        serverVariables: {},
        schemes: [],
        auth: {},
        parameters: {},
        mediaType: build(data).body?.mediaTypes[0],
        bodyText: '',
        bodyFields: {},
        bodyFiles: {},
        ...overrides,
    };
}

/** An operation with only the given parameters and no body. */
function withParameters(parameters: unknown[]) {
    const data = operationData();
    data.operation.parameters = parameters as OpenAPIOperationData['operation']['parameters'];
    data.operation.requestBody = undefined;
    return data;
}

const object = (schema: object) => schema as OpenAPIV3.SchemaObject;

describe('buildTryItOperation', () => {
    it('describes parameters with their style, defaults and placeholders', () => {
        const data = operationData();
        const { parameters } = build(data);
        expect(parameters).toMatchObject([
            {
                name: 'petId',
                in: 'path',
                required: true,
                style: 'simple',
                explode: false,
                placeholder: '42',
                defaultValue: '42',
            },
            { name: 'limit', in: 'query', style: 'form', explode: true, defaultValue: 10 },
            { name: 'sort', in: 'query', required: true, placeholder: 'asc' },
            { name: 'X-Trace', in: 'header', required: false, placeholder: 'string' },
        ]);
        // The docs' parameter schema, which carries the parameter's description and deprecation.
        const sort = data.operation.parameters?.[2] as OpenAPIV3.ParameterObject;
        expect(parameters[2]?.schema).toMatchObject(sort.schema as OpenAPIV3.SchemaObject);
    });

    it('gives JSON bodies their schema and form bodies their writable fields', () => {
        const { body } = build(operationData());
        const [json, multipart] = body?.mediaTypes ?? [];
        expect(json?.kind).toBe('json');
        expect(JSON.parse(json?.examples[0]?.value ?? '')).toEqual({ name: 'Rex' });
        expect(multipart?.kind).toBe('multipart');
        const fields = multipart?.schema ? getFields({ schema: multipart.schema }) : [];
        expect(
            fields.map((field) => [field.name, field.required, getInputKind(field.schema)])
        ).toEqual([
            ['caption', false, 'scalar'],
            ['photo', true, 'file'],
        ]);
    });

    it('lists each security requirement as an option', () => {
        expect(build(operationData()).securityOptions).toEqual([
            { label: 'bearer', schemes: ['bearer'] },
            { label: 'key', schemes: ['key'] },
        ]);
    });

    it('keeps the operation-level parameter when the path item defines the same one', () => {
        const { parameters } = build(
            withParameters([
                { name: 'petId', in: 'path', description: 'path item' },
                { name: 'petId', in: 'path', description: 'operation' },
            ])
        );
        expect(parameters).toHaveLength(1);
        expect(parameters[0]?.schema.description).toBe('operation');
    });

    it('lists the response examples the docs show, in their order', () => {
        const data = operationData();
        data.operation.deprecated = true;
        data.operation.responses = {
            default: { description: 'Error' },
            '404': { description: 'Not found', 'x-hideSample': true },
            '200': { description: 'OK', content: { 'application/json': { example: { id: 1 } } } },
        };
        const { deprecated, responses } = build(data);
        expect(deprecated).toBe(true);
        expect(responses.map((response) => response.status)).toEqual(['200', 'default']);
        expect(JSON.parse(responses[0]?.example ?? '')).toEqual({ id: 1 });
    });
});

describe('schema helpers', () => {
    it('merges allOf like the docs, without read-only fields, and keeps maps apart', () => {
        const schema = object({
            allOf: [
                { type: 'object', required: ['a'], properties: { a: { type: 'string' } } },
                { properties: { b: { type: 'integer' }, id: { type: 'string', readOnly: true } } },
            ],
            additionalProperties: { type: 'string' },
        });
        expect(getFields({ schema }).map((field) => [field.name, field.required])).toEqual([
            ['a', true],
            ['b', false],
        ]);
        expect(getMapSchema(schema)?.type).toBe('string');
    });

    it('labels variants by discriminator, and treats anyOf with null as nullable', () => {
        const variants = getVariants(
            object({
                oneOf: [
                    {
                        title: 'Address',
                        type: 'object',
                        properties: { kind: { const: 'address' } },
                    },
                    { type: 'object', properties: { kind: { enum: ['pickup'] } } },
                ],
                discriminator: { propertyName: 'kind' },
            })
        );
        if (!variants) {
            throw new Error('No variants');
        }
        expect([0, 1].map((index) => getVariantLabel({ variants, index }))).toEqual([
            'address',
            'pickup',
        ]);
        expect(getVariants(object({ anyOf: [{ type: 'string' }, { type: 'null' }] }))).toBeNull();
        // A single variant still gives its fields, like `oneOf: [SitePointer]`.
        const single = object({ oneOf: [{ type: 'object', properties: { id: {} } }] });
        expect(getVariants(single)?.schemas).toHaveLength(1);
        const role = object({ oneOf: [{ type: 'string', enum: ['admin'] }, { type: 'null' }] });
        expect(getInputKind(role)).toBe('scalar');
    });

    it('stops at recursive schemas instead of unfolding them', () => {
        const node: Record<string, unknown> = { type: 'object', properties: {} };
        (node.properties as Record<string, unknown>).children = { type: 'array', items: node };
        const [children] = getFields({ schema: object(node) });
        expect(getInputKind(object(node))).toBe('object');
        expect(children && getInputKind(children.schema)).toBe('items');
        expect(children?.schema.items).toBe(node);
    });

    it('picks a variant by its discriminator, then by the properties a value has', () => {
        const variants = getVariants(
            object({
                oneOf: [
                    {
                        title: 'Cat',
                        type: 'object',
                        properties: { pet: { const: 'cat' }, meow: { type: 'string' } },
                    },
                    {
                        title: 'Dog',
                        type: 'object',
                        properties: { pet: { const: 'dog' }, bark: { type: 'string' } },
                    },
                ],
                discriminator: { propertyName: 'pet' },
            })
        );
        if (!variants) {
            throw new Error('No variants');
        }
        expect(pickVariant({ variants, value: { pet: 'dog' } })).toBe(1);
        expect(pickVariant({ variants: { schemas: variants.schemas }, value: { meow: 'x' } })).toBe(
            0
        );
    });

    it('keeps only the keys of the variant picked, with its fixed values', () => {
        const base = object({
            oneOf: [
                {
                    type: 'object',
                    properties: { type: { enum: ['rules'] }, rules: { type: 'array' } },
                },
                { type: 'object', properties: { type: { enum: ['none'] } } },
            ],
        });
        const variants = getVariants(base);
        if (!variants) {
            throw new Error('No variants');
        }
        expect(
            switchVariant({ base, variants, index: 1, value: { type: 'rules', rules: [] } })
        ).toEqual({ type: 'none' });
    });

    it('finds required fields missing deep in a JSON value', () => {
        const schema = object({
            type: 'object',
            required: ['to', 'parcels'],
            properties: {
                to: {
                    type: 'object',
                    required: ['city'],
                    properties: { city: { type: 'string' } },
                },
                parcels: {
                    type: 'array',
                    items: {
                        type: 'object',
                        required: ['weight'],
                        properties: { weight: { type: 'number' } },
                    },
                },
            },
        });
        expect(
            findMissingFields({ schema, value: { to: {}, parcels: [{}, { weight: 1 }] } })
        ).toEqual(['to.city', 'parcels.0.weight']);
    });

    it('turns typed text into the JSON value its schema asks for', () => {
        expect(toScalarValue({ schema: { type: 'integer' }, text: '5' })).toBe(5);
        expect(toScalarValue({ schema: { type: 'integer' }, text: '5.' })).toBe('5.');
        expect(toScalarValue({ schema: { type: 'boolean' }, text: 'false' })).toBe(false);
        expect(
            toScalarValue({ schema: { type: 'string', nullable: true }, text: 'null' })
        ).toBeNull();
        expect(toScalarValue({ schema: { type: 'string' }, text: '' })).toBeUndefined();
    });

    it('sets a value deep down and keeps the branches it does not touch', () => {
        const root = { a: { b: 1 }, list: [{ x: 1 }, { x: 2 }], other: { c: 2 } };
        const next = setIn({ root, path: ['a', 'b'], value: 3 }) as typeof root;
        expect(next.a.b).toBe(3);
        expect(next.other).toBe(root.other);
        expect(next.list).toBe(root.list);
        expect(setIn({ root, path: ['list', '0'], value: undefined })).toMatchObject({
            list: [{ x: 2 }],
        });
        expect(setIn({ root, path: ['other'], value: undefined })).not.toHaveProperty('other');
    });

    it('warns about values that do not match their schema', () => {
        expect(checkValue({ schema: { type: 'integer', minimum: 1 }, value: '0' })).toEqual({
            key: 'tryit_check_minimum',
            value: '1',
        });
        expect(checkValue({ schema: { type: 'integer' }, value: '1.5' })?.key).toBe(
            'tryit_check_integer'
        );
        // OpenAPI 3.0 flags the bound; 3.1 gives it.
        expect(
            checkValue({
                schema: { type: 'number', maximum: 10, exclusiveMaximum: true },
                value: '10',
            })?.key
        ).toBe('tryit_check_below');
        expect(
            checkValue({ schema: object({ type: 'number', exclusiveMinimum: 0 }), value: '0' })?.key
        ).toBe('tryit_check_above');
        expect(
            checkValue({ schema: { type: 'string', format: 'email' }, value: 'nope' })?.key
        ).toBe('tryit_check_format');
        expect(
            checkValue({
                schema: { type: 'string', format: 'date-time' },
                value: '2026-11-26T10:22:05Z',
            })
        ).toBeNull();
        expect(
            checkValue({ schema: { type: 'string', pattern: '^[A-Z]{2}$' }, value: 'fr' })?.key
        ).toBe('tryit_check_pattern');
        expect(checkValue({ schema: { type: 'string', pattern: '(?<' }, value: 'x' })).toBeNull();
        expect(checkValue({ schema: { type: 'string', format: 'email' }, value: '' })).toBeNull();
    });
});

describe('buildTryItRequest', () => {
    const data = operationData();
    const operation = build(data);
    const [bearer, key] = data.securities;

    it('builds the URL, headers and JSON body', () => {
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    serverVariables: { region: 'us' },
                    schemes: bearer ? [bearer] : [],
                    auth: { [authKey({ scheme: 'bearer' })]: 'secret' },
                    parameters: {
                        'path:petId': 'a b',
                        'query:sort': 'desc',
                        'header:X-Trace': 'abc',
                    },
                    bodyText: '{"name":"Rex"}',
                },
            }),
        });
        expect(request).toEqual({
            url: 'https://us.example.com/v1/pets/a%20b?sort=desc',
            method: 'POST',
            headers: {
                'X-Trace': 'abc',
                Authorization: 'Bearer secret',
                'Content-Type': 'application/json',
            },
            body: '{"name":"Rex"}',
            cookies: '',
            secrets: ['secret'],
        });
    });

    it('sends optional parameters only when they are filled, numbers as text', () => {
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    parameters: { 'path:petId': 1, 'query:sort': 'asc', 'query:limit': '' },
                    bodyText: '{"name":"Rex"}',
                },
            }),
        });
        expect(request.url).toBe('https://eu.example.com/v1/pets/1?sort=asc');
        expect(request.headers['X-Trace']).toBeUndefined();
    });

    it('puts query API keys in the query string', () => {
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    schemes: key ? [key] : [],
                    auth: { [authKey({ scheme: 'key' })]: 'k' },
                    parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                    bodyText: '{}',
                },
            }),
        });
        expect(request.url).toBe('https://eu.example.com/v1/pets/1?sort=asc&api_key=k');
    });

    it('encodes basic auth as UTF-8', () => {
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    schemes: [['basic', { type: 'http', scheme: 'basic' }]],
                    auth: {
                        [authKey({ scheme: 'basic', part: 'username' })]: 'é',
                        [authKey({ scheme: 'basic', part: 'password' })]: 'p',
                    },
                },
            }),
        });
        expect(request.headers.Authorization).toBe(`Basic ${btoa('Ã©:p')}`);
    });

    it('sends multipart bodies without a Content-Type so the browser adds the boundary', () => {
        const multipart = operation.body?.mediaTypes[1];
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    mediaType: multipart,
                    parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                    bodyFields: { caption: 'hi' },
                    bodyFiles: { photo: [new File(['x'], 'photo.png')] },
                },
            }),
        });
        expect(request.headers['Content-Type']).toBeUndefined();
        const form = request.body as FormData;
        expect(form.get('caption')).toBe('hi');
        expect(form.get('photo')).toBeInstanceOf(File);
    });

    it('routes through the proxy and forwards cookies in a header', () => {
        const proxied = toProxyRequest({
            request: {
                url: 'https://api.example.com/x?a=1',
                method: 'GET',
                headers: {},
                body: undefined,
                cookies: 'session=1',
                secrets: [],
            },
            proxyUrl: 'https://app.gitbook.com/~scalar/proxy?token=t&site_id=s',
        });
        const url = new URL(proxied.url);
        expect(url.searchParams.get('scalar_url')).toBe('https://api.example.com/x?a=1');
        expect(url.searchParams.get('token')).toBe('t');
        expect(proxied.headers['X-Scalar-Cookie']).toBe('session=1');
    });

    it('serializes query lists by style', () => {
        const list = { type: 'array', items: { type: 'string' } };
        const arrays = withParameters([
            { name: 'id', in: 'query', schema: list },
            { name: 'tag', in: 'query', explode: false, schema: list },
            { name: 'space', in: 'query', style: 'spaceDelimited', explode: false, schema: list },
            { name: 'pipe', in: 'query', style: 'pipeDelimited', explode: false, schema: list },
        ]);
        const request = buildTryItRequest({
            operation: build(arrays),
            values: values({
                data: arrays,
                overrides: {
                    parameters: {
                        'query:id': [1, 2],
                        'query:tag': ['a', 'b'],
                        'query:space': ['a', 'b'],
                        'query:pipe': ['a', 'b'],
                    },
                },
            }),
        });
        expect(new URL(request.url).search).toBe('?id=1&id=2&tag=a%2Cb&space=a+b&pipe=a%7Cb');
    });

    it('serializes objects as deepObject, and content parameters as JSON', () => {
        const objects = withParameters([
            {
                name: 'filter',
                in: 'query',
                style: 'deepObject',
                explode: true,
                schema: { type: 'object', properties: { carrier: { type: 'string' } } },
            },
            {
                name: 'where',
                in: 'query',
                content: { 'application/json': { schema: { type: 'object' } } },
            },
        ]);
        const request = buildTryItRequest({
            operation: build(objects),
            values: values({
                data: objects,
                overrides: {
                    parameters: {
                        'query:filter': { carrier: 'dhl', country: '' },
                        'query:where': { a: 1 },
                    },
                },
            }),
        });
        const search = new URL(request.url).searchParams;
        expect(search.get('filter[carrier]')).toBe('dhl');
        expect(search.has('filter[country]')).toBe(false);
        expect(search.get('where')).toBe('{"a":1}');
    });

    it('serializes path parameters by style', () => {
        const list = { type: 'array', items: { type: 'string' } };
        const path = withParameters([
            { name: 'a', in: 'path', schema: list },
            { name: 'b', in: 'path', style: 'label', schema: list },
            { name: 'c', in: 'path', style: 'matrix', explode: true, schema: list },
        ]);
        path.path = '/x/{a}/{b}/{c}';
        const request = buildTryItRequest({
            operation: build(path),
            values: values({
                data: path,
                overrides: {
                    parameters: {
                        'path:a': ['1', '2'],
                        'path:b': ['3', '4'],
                        'path:c': ['5', '6'],
                    },
                },
            }),
        });
        expect(request.url).toBe('https://eu.example.com/v1/x/1,2/.3,4/;c=5;c=6');
    });

    it('lets auth replace a header parameter of the same name, whatever its case', () => {
        const withHeader = withParameters([{ name: 'authorization', in: 'header' }]);
        const request = buildTryItRequest({
            operation: build(withHeader),
            values: values({
                data: withHeader,
                overrides: {
                    schemes: bearer ? [bearer] : [],
                    auth: { [authKey({ scheme: 'bearer' })]: 'secret' },
                    parameters: { 'header:authorization': 'manual' },
                },
            }),
        });
        expect(request.headers).toEqual({ Authorization: 'Bearer secret' });
    });

    it('never sends a multipart Content-Type without a boundary', () => {
        const opaque = operationData();
        opaque.operation.requestBody = {
            content: { 'multipart/form-data': { schema: { type: 'object' } } },
        };
        const operation = build(opaque);
        expect(operation.body?.mediaTypes[0]?.kind).toBe('raw');
        const request = buildTryItRequest({
            operation,
            values: values({
                data: opaque,
                overrides: { parameters: { 'path:petId': '1' }, bodyText: 'x' },
            }),
        });
        expect(request.headers['Content-Type']).toBeUndefined();
    });

    it('adds reader-defined headers and query parameters, with auth taking precedence', () => {
        const extra = withParameters([]);
        const request = buildTryItRequest({
            operation: build(extra),
            values: values({
                data: extra,
                overrides: {
                    schemes: bearer ? [bearer] : [],
                    auth: { [authKey({ scheme: 'bearer' })]: 'secret' },
                    extraParameters: [
                        { in: 'header', name: 'X-Api-Version', value: '2' },
                        { in: 'header', name: 'authorization', value: 'manual' },
                        { in: 'query', name: 'filter', value: 'a b' },
                        { in: 'query', name: '', value: 'ignored' },
                    ],
                },
            }),
        });
        expect(request.url).toBe('https://eu.example.com/v1/pets/{petId}?filter=a+b');
        expect(request.headers).toEqual({ 'X-Api-Version': '2', Authorization: 'Bearer secret' });
    });
});

describe('findMissing', () => {
    const data = operationData();
    const operation = build(data);

    it('reports required parameters, then the body, then fields inside the body', () => {
        expect(findMissing({ operation, values: values({ data }), bodyValue: undefined })).toEqual([
            'path:petId',
            'query:sort',
            'body',
        ]);
        expect(
            findMissing({
                operation,
                values: values({ data, overrides: { bodyText: '{}' } }),
                bodyValue: {},
            })
        ).toEqual(['path:petId', 'query:sort', 'body:name']);
    });

    it('reports the files a form body requires', () => {
        const multipart = operation.body?.mediaTypes[1];
        expect(
            findMissing({
                operation,
                values: values({
                    data,
                    overrides: {
                        mediaType: multipart,
                        parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                    },
                }),
                bodyValue: undefined,
            })
        ).toEqual(['body:photo']);
    });
});

describe('request code', () => {
    const data = operationData();
    const operation = build(data);

    it('hands the request to the code generators with a parsed JSON body', () => {
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                    bodyText: '{"name":"Rex"}',
                },
            }),
        });
        expect(toCodeSampleInput({ request, mediaType: operation.body?.mediaTypes[0] })).toEqual({
            method: 'POST',
            url: { origin: 'https://eu.example.com', path: '/v1/pets/1?sort=asc' },
            headers: { 'Content-Type': 'application/json' },
            body: { name: 'Rex' },
        });
    });

    it('declares the multipart type the browser would add, and names files', () => {
        const multipart = operation.body?.mediaTypes[1];
        const request = buildTryItRequest({
            operation,
            values: values({
                data,
                overrides: {
                    mediaType: multipart,
                    parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                    bodyFiles: { photo: [new File(['x'], 'photo.png')] },
                },
            }),
        });
        expect(toCodeSampleInput({ request, mediaType: multipart })).toMatchObject({
            headers: { 'Content-Type': 'multipart/form-data' },
            body: { photo: 'photo.png' },
        });
    });

    it('masks credentials but keeps their end', () => {
        expect(
            maskSecrets({ text: 'Bearer sk_live_1234567890', secrets: ['sk_live_1234567890'] })
        ).toBe('Bearer ••••••7890');
        expect(maskSecrets({ text: 'key=short', secrets: ['short'] })).toBe('key=••••••');
    });
});

describe('streamed responses', () => {
    it('recognizes event streams and newline-delimited JSON', () => {
        expect(getStreamKind('text/event-stream; charset=utf-8')).toBe('sse');
        expect(getStreamKind('application/x-ndjson')).toBe('ndjson');
        expect(getStreamKind('application/json')).toBeNull();
    });

    it('emits server-sent events once complete, across chunks', () => {
        const events: TryItStreamEvent[] = [];
        const parser = createStreamParser({ kind: 'sse', onEvent: (event) => events.push(event) });
        parser.push(': keep-alive\n\nevent: quote\nid: 1\ndata: {"a":');
        expect(events).toEqual([]);
        parser.push('1}\ndata: more\n\ndata: last');
        parser.end();
        expect(events).toEqual([
            { event: 'quote', id: '1', data: '{"a":1}\nmore' },
            { data: 'last' },
        ]);
    });

    it('emits one event per line of NDJSON', () => {
        const events: TryItStreamEvent[] = [];
        const parser = createStreamParser({
            kind: 'ndjson',
            onEvent: (event) => events.push(event),
        });
        parser.push('{"a":1}\n{"b"');
        parser.push(':2}\r\n\n');
        parser.end();
        expect(events.map((event) => event.data)).toEqual(['{"a":1}', '{"b":2}']);
    });
});
