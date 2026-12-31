import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import Server from 'next/dist/server/base-server';
import { format as nodeFormat } from 'node:util';

import { redactConsole, redactErrorPage, redactJWTs } from './redact-logs';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const TOKEN = [encode({ alg: 'HS256' }), encode({ site: 'site_1' }), 'c2lnbmF0dXJl'].join('.');
const PATH = `/sites/static/url/docs.example.com/${encodeURIComponent(`(apiToken:${TOKEN},site:site_1)`)}/page`;
const REDACTED_PATH = PATH.replace(TOKEN, '[redacted]');

describe.each([
    ['with the format of Node.js', nodeFormat],
    ['without it', undefined],
])('redactJWTs %s', (_format, format) => {
    it('keeps the rest of a path', () => {
        expect(redactJWTs([`Failed to render ${PATH}`], format)).toEqual([
            `Failed to render ${REDACTED_PATH}`,
        ]);
    });

    it('redacts every token of a text', () => {
        expect(redactJWTs([TOKEN, TOKEN], format)).toEqual(['[redacted] [redacted]']);
    });

    it.each([
        ['the message of an error', () => new Error(PATH)],
        ['a property of an error', () => Object.assign(new Error('failed'), { page: PATH })],
        ['the cause of an error', () => new Error('failed', { cause: new Error(PATH) })],
        ['a deeply nested object', () => ({ a: { b: { c: { d: { paths: [PATH] } } } } })],
        ['a URL', () => new URL(PATH, 'https://example.com')],
        ['headers', () => new Headers({ 'x-path': PATH })],
        ['a map', () => new Map([['path', PATH]])],
        ['a set', () => new Set([PATH])],
        ['search params', () => new URLSearchParams({ path: PATH })],
        ['the URL of a request', () => new Request(new URL(PATH, 'https://example.com'))],
        [
            'the headers of a request',
            () => new Request('https://example.com', { headers: { authorization: TOKEN } }),
        ],
        ['an aggregate error', () => new AggregateError([new Error(PATH)])],
        [
            'a circular object',
            () => {
                const value: Record<string, unknown> = { path: PATH };
                value.self = value;
                return value;
            },
        ],
    ])('redacts %s', (_name, getValue) => {
        const [text, ...rest] = redactJWTs(['failed', getValue()], format);

        expect(text).toContain('[redacted]');
        expect(text).not.toContain(TOKEN);
        expect(rest).toEqual([]);
    });

    it('hides an object it can not read', () => {
        const value = {
            get broken() {
                throw new Error('failed');
            },
        };

        expect(redactJWTs([TOKEN, value], format)).toEqual(['[redacted]', '[unserializable]']);
    });

    it.each([
        ['an error', new Error('failed')],
        ['an object', { id: 1n, name: 'site_1' }],
        ['a number', 42],
        ['nothing', undefined],
        ['null', null],
        ['a function', () => {}],
        ['an object without JSON', { toJSON: () => undefined }],
        ['a text with dots', 'docs.example.com/eyJ/page.html'],
    ])('returns %s without a token as is', (_name, value) => {
        const data = ['failed', value];
        expect(redactJWTs(data, format)).toBe(data);
    });
});

describe('redactJWTs with the format of Node.js', () => {
    it.each([
        ['toJSON', { path: PATH, toJSON: () => ({}) }],
        ['a symbol', { [Symbol('path')]: PATH }],
    ])('redacts what %s hides from JSON', (_name, value) => {
        const [text] = redactJWTs([value], nodeFormat);

        expect(text).toContain('[redacted]');
        expect(text).not.toContain(TOKEN);
    });
});

describe('redactConsole', () => {
    const methods = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;
    const originals = methods.map((method) => [method, console[method]] as const);
    afterEach(() => {
        for (const [method, original] of originals) {
            console[method] = original;
        }
    });

    it('redacts what every method logs', () => {
        const logs = methods.map((method) => spyOn(console, method).mockImplementation(() => {}));
        redactConsole();

        for (const method of methods) {
            console[method]('Failed to render', PATH, 500);
        }

        for (const log of logs) {
            expect(log.mock.calls).toEqual([[`Failed to render ${REDACTED_PATH} 500`]]);
        }
    });
});

describe('redactErrorPage', () => {
    afterEach(() => {
        Reflect.deleteProperty(Error.prototype, 'page');
    });

    it('redacts the path that Next.js adds to a failed render', async () => {
        redactErrorPage();
        const failure = new Error('failed');
        const server = {
            minimalMode: true,
            hasPage: async () => false,
            getRouteMatch: () => {
                throw failure;
            },
        };
        const context = { req: {}, res: {}, query: {}, pathname: PATH };

        const render = Reflect.get(Server.prototype, 'renderToResponseImpl').call(server, context);

        await expect(render).rejects.toBe(failure);
        expect(failure).toHaveProperty('page', REDACTED_PATH);
    });
});
