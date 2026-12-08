import { describe, expect, it } from 'bun:test';

import { translations } from '../translations';
import type { OpenAPIOperationData } from '../types';
import { buildTryItOperation } from './buildTryItOperation';
import { type TryItValues, authKey, buildTryItRequest, toProxyRequest } from './request';
import { type TryItStreamEvent, createStreamParser, getStreamKind } from './response';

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

function values(data: OpenAPIOperationData, overrides: Partial<TryItValues> = {}): TryItValues {
    const operation = buildTryItOperation({ data: data, context });
    return {
        server: data.servers[0],
        serverVariables: {},
        schemes: [],
        auth: {},
        parameters: {},
        mediaType: operation.body?.mediaTypes[0],
        bodyText: '',
        bodyFields: {},
        bodyFiles: {},
        ...overrides,
    };
}

describe('buildTryItOperation', () => {
    it('describes parameters with their defaults, placeholders and enums', () => {
        const operation = buildTryItOperation({ data: operationData(), context });
        expect(operation.parameters).toEqual([
            {
                name: 'petId',
                in: 'path',
                required: true,
                description: undefined,
                placeholder: '42',
                defaultValue: '42',
            },
            {
                name: 'limit',
                in: 'query',
                required: false,
                description: undefined,
                placeholder: '10',
                defaultValue: '10',
            },
            {
                name: 'sort',
                in: 'query',
                required: true,
                description: undefined,
                enum: ['asc', 'desc'],
                placeholder: 'asc',
            },
            {
                name: 'X-Trace',
                in: 'header',
                required: false,
                description: undefined,
                placeholder: 'string',
            },
        ]);
    });

    it('turns JSON bodies into editable text and multipart bodies into fields', () => {
        const { body } = buildTryItOperation({ data: operationData(), context });
        expect(body?.required).toBe(true);

        const [json, multipart] = body?.mediaTypes ?? [];
        expect(json?.kind).toBe('raw');
        expect(JSON.parse(json?.examples[0]?.value ?? '')).toEqual({ name: 'Rex' });

        expect(multipart?.kind).toBe('multipart');
        expect(
            multipart?.fields.map((field) => [field.name, field.required, field.binary])
        ).toEqual([
            ['caption', false, false],
            ['photo', true, true],
        ]);
    });

    it('lists each security requirement as an option', () => {
        const { securityOptions } = buildTryItOperation({ data: operationData(), context });
        expect(securityOptions).toEqual([
            { label: 'bearer', schemes: ['bearer'] },
            { label: 'key', schemes: ['key'] },
        ]);
    });

    it('offers true and false for boolean parameters', () => {
        const data = operationData();
        data.operation.parameters = [
            { name: 'nested', in: 'query', schema: { type: 'boolean', default: true } },
        ];
        expect(buildTryItOperation({ data: data, context }).parameters[0]).toMatchObject({
            enum: ['true', 'false'],
            defaultValue: 'true',
        });
    });

    it('keeps the operation-level parameter when the path item defines the same one', () => {
        const data = operationData();
        data.operation.parameters = [
            { name: 'petId', in: 'path', description: 'path item' },
            { name: 'petId', in: 'path', description: 'operation' },
        ];
        const { parameters } = buildTryItOperation({ data: data, context });
        expect(parameters).toHaveLength(1);
        expect(parameters[0]?.description).toBe('operation');
    });
});

describe('buildTryItRequest', () => {
    const data = operationData();
    const operation = buildTryItOperation({ data: data, context });
    const [bearer, key] = data.securities;

    it('builds the URL, headers and JSON body', () => {
        const request = buildTryItRequest(
            operation,
            values(data, {
                serverVariables: { region: 'us' },
                schemes: bearer ? [bearer] : [],
                auth: { [authKey('bearer')]: 'secret' },
                parameters: {
                    'path:petId': 'a b',
                    'query:sort': 'desc',
                    'header:X-Trace': 'abc',
                },
                bodyText: '{"name":"Rex"}',
            })
        );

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
            missing: [],
        });
    });

    it('reports empty required fields', () => {
        const request = buildTryItRequest(operation, values(data));
        expect(request.missing).toEqual(['petId', 'sort', 'body']);
    });

    it('puts query API keys in the query string', () => {
        const request = buildTryItRequest(
            operation,
            values(data, {
                schemes: key ? [key] : [],
                auth: { [authKey('key')]: 'k' },
                parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                bodyText: '{}',
            })
        );
        expect(request.url).toBe('https://eu.example.com/v1/pets/1?sort=asc&api_key=k');
    });

    it('encodes basic auth as UTF-8', () => {
        const request = buildTryItRequest(
            operation,
            values(data, {
                schemes: [['basic', { type: 'http', scheme: 'basic' }]],
                auth: { [authKey('basic', 'username')]: 'é', [authKey('basic', 'password')]: 'p' },
            })
        );
        expect(request.headers.Authorization).toBe(`Basic ${btoa('Ã©:p')}`);
    });

    it('sends multipart bodies without a Content-Type so the browser adds the boundary', () => {
        const multipart = operation.body?.mediaTypes[1];
        const photo = new File(['x'], 'photo.png');
        const request = buildTryItRequest(
            operation,
            values(data, {
                mediaType: multipart,
                parameters: { 'path:petId': '1', 'query:sort': 'asc' },
                bodyFields: { caption: 'hi' },
                bodyFiles: { photo: [photo] },
            })
        );
        expect(request.headers['Content-Type']).toBeUndefined();
        expect(request.body).toBeInstanceOf(FormData);
        const form = request.body as FormData;
        expect(form.get('caption')).toBe('hi');
        expect(form.get('photo')).toBeInstanceOf(File);
    });

    it('routes through the proxy and forwards cookies in a header', () => {
        const proxied = toProxyRequest(
            {
                url: 'https://api.example.com/x?a=1',
                method: 'GET',
                headers: {},
                body: undefined,
                cookies: 'session=1',
                missing: [],
            },
            'https://app.gitbook.com/~scalar/proxy?token=t&site_id=s'
        );
        const url = new URL(proxied.url);
        expect(url.searchParams.get('scalar_url')).toBe('https://api.example.com/x?a=1');
        expect(url.searchParams.get('token')).toBe('t');
        expect(proxied.headers['X-Scalar-Cookie']).toBe('session=1');
    });

    it('repeats exploded array query parameters', () => {
        const arrays = operationData();
        arrays.operation.parameters = [
            { name: 'id', in: 'query', schema: { type: 'array', items: { type: 'string' } } },
            {
                name: 'tag',
                in: 'query',
                explode: false,
                schema: { type: 'array', items: { type: 'string' } },
            },
        ];
        arrays.operation.requestBody = undefined;
        const request = buildTryItRequest(
            buildTryItOperation({ data: arrays, context }),
            values(arrays, { parameters: { 'query:id': '1, 2', 'query:tag': 'a,b' } })
        );
        expect(request.url).toBe('https://eu.example.com/v1/pets/{petId}?id=1&id=2&tag=a%2Cb');
    });

    it('lets auth replace a header parameter of the same name, whatever its case', () => {
        const withHeader = operationData();
        withHeader.operation.parameters = [{ name: 'authorization', in: 'header' }];
        withHeader.operation.requestBody = undefined;
        const request = buildTryItRequest(
            buildTryItOperation({ data: withHeader, context }),
            values(withHeader, {
                schemes: bearer ? [bearer] : [],
                auth: { [authKey('bearer')]: 'secret' },
                parameters: { 'header:authorization': 'manual' },
            })
        );
        expect(request.headers).toEqual({ Authorization: 'Bearer secret' });
    });

    it('never sends a multipart Content-Type without a boundary', () => {
        const opaque = operationData();
        opaque.operation.requestBody = {
            content: { 'multipart/form-data': { schema: { type: 'object' } } },
        };
        const operation = buildTryItOperation({ data: opaque, context });
        expect(operation.body?.mediaTypes[0]?.kind).toBe('raw');
        const request = buildTryItRequest(
            operation,
            values(opaque, { parameters: { 'path:petId': '1' }, bodyText: 'x' })
        );
        expect(request.headers['Content-Type']).toBeUndefined();
    });

    it('adds reader-defined headers and query parameters, with auth taking precedence', () => {
        const extra = operationData();
        extra.operation.parameters = [];
        extra.operation.requestBody = undefined;
        const request = buildTryItRequest(
            buildTryItOperation({ data: extra, context }),
            values(extra, {
                schemes: bearer ? [bearer] : [],
                auth: { [authKey('bearer')]: 'secret' },
                extraParameters: [
                    { in: 'header', name: 'X-Api-Version', value: '2' },
                    { in: 'header', name: 'authorization', value: 'manual' },
                    { in: 'query', name: 'filter', value: 'a b' },
                    { in: 'query', name: '', value: 'ignored' },
                ],
            })
        );
        expect(request.url).toBe('https://eu.example.com/v1/pets/{petId}?filter=a+b');
        expect(request.headers).toEqual({ 'X-Api-Version': '2', Authorization: 'Bearer secret' });
    });

    it('skips unchecked optional parameters and extra rows, but never required ones', () => {
        const checks = operationData();
        checks.operation.requestBody = undefined;
        const request = buildTryItRequest(
            buildTryItOperation({ data: checks, context }),
            values(checks, {
                parameters: {
                    'path:petId': '1',
                    'query:limit': '10',
                    'query:sort': 'asc',
                    'header:X-Trace': 'abc',
                },
                enabledParameters: {
                    'query:limit': false,
                    'query:sort': false,
                    'header:X-Trace': true,
                },
                extraParameters: [
                    { in: 'header', name: 'Accept', value: '*/*' },
                    { in: 'query', name: 'debug', value: '1', enabled: false },
                ],
            })
        );
        expect(request.url).toBe('https://eu.example.com/v1/pets/1?sort=asc');
        expect(request.headers).toEqual({ 'X-Trace': 'abc', Accept: '*/*' });
    });
});

describe('buildTryItOperation, for the dialog', () => {
    it('lists the response examples the docs show, in their order', () => {
        const data = operationData();
        data.operation.deprecated = true;
        data.operation.responses = {
            default: { description: 'Error' },
            '404': { description: 'Not found', 'x-hideSample': true },
            '200': { description: 'OK', content: { 'application/json': { example: { id: 1 } } } },
        };
        const operation = buildTryItOperation({ data, context });
        expect(operation.deprecated).toBe(true);
        expect(operation.responses.map((response) => response.status)).toEqual(['200', 'default']);
        expect(JSON.parse(operation.responses[0]?.example ?? '')).toEqual({ id: 1 });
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
