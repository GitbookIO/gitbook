import { afterEach, describe, expect, it, spyOn } from 'bun:test';

import { redactConsole, redactJWTs } from './redact-logs';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const TOKEN = [encode({ alg: 'HS256' }), encode({ site: 'site_1' }), 'c2lnbmF0dXJl'].join('.');
const PATH = `/sites/static/url/docs.example.com/${encodeURIComponent(`(apiToken:${TOKEN},site:site_1)`)}/page`;
const REDACTED_PATH = PATH.replace(TOKEN, '[redacted]');

describe('redactJWTs', () => {
    it('keeps the rest of a path', () => {
        expect(redactJWTs(`Failed to render ${PATH}`)).toBe(`Failed to render ${REDACTED_PATH}`);
    });

    it('redacts every token of a text', () => {
        expect(redactJWTs(`${TOKEN} ${TOKEN}`)).toBe('[redacted] [redacted]');
    });

    it.each([
        ['the message of an error', () => new Error(PATH)],
        ['a property of an error', () => Object.assign(new Error('failed'), { page: PATH })],
        ['the cause of an error', () => new Error('failed', { cause: new Error(PATH) })],
        ['a nested object', () => ({ request: { paths: [PATH] } })],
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
        const redacted = redactJWTs(getValue());

        expect(redacted).toContain('[redacted]');
        expect(redacted).not.toContain(TOKEN);
    });

    it('hides an object it can not read', () => {
        const value = Object.create(null, {
            path: { enumerable: true, value: PATH },
            broken: {
                enumerable: true,
                get() {
                    throw new Error('failed');
                },
            },
        });

        expect(redactJWTs(value)).toBe('[unserializable]');
    });

    it.each([
        ['an error', new Error('failed')],
        ['an object', { id: 1n, name: 'site_1' }],
        ['a number', 42],
        ['nothing', undefined],
        ['null', null],
        ['a text with dots', 'docs.example.com/eyJ/page.html'],
    ])('returns %s without a token as is', (_name, value) => {
        expect(redactJWTs(value)).toBe(value);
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
            expect(log.mock.calls).toEqual([['Failed to render', REDACTED_PATH, 500]]);
        }
    });
});
