import { afterAll, afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';

import type * as api from '@gitbook/api';

afterAll(() => mock.restore());

const MAX_BODY_BYTES = 64 * 1024;

const trackedEvents: api.SiteInsightsEvent[] = [];
const originalFetch = globalThis.fetch;

const realGlobals = await import('@/lib/env/globals');
mock.module('@/lib/env/globals', () => ({ ...realGlobals, GITBOOK_DISABLE_TRACKING: false }));

const { serveProxyAnalyticsEvent } = await import('./tracking');

beforeEach(() => {
    globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as { events: api.SiteInsightsEvent[] };
        trackedEvents.push(...body.events);
        return new Response(null, { status: 204 });
    }) as typeof fetch;
});

afterEach(() => {
    globalThis.fetch = originalFetch;
});

function eventRequest(
    params: Record<string, string>,
    body: BodyInit | null,
    headers: Record<string, string> = {}
) {
    const url = new URL('https://docs.example.com/~gitbook/__evt');
    for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, value);
    }
    return new Request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body,
    });
}

function unsignedJWT(payload: unknown) {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    return `${encode({ alg: 'HS256' })}.${encode(payload)}.signature`;
}

function freshEvents(count = 1) {
    return JSON.stringify({
        events: Array.from({ length: count }, () => ({
            type: 'page_view',
            timestamp: new Date().toISOString(),
        })),
    });
}

describe('serveProxyAnalyticsEvent', () => {
    it.each([
        ['../x?foo=bar', 'site'],
        ['org', '../../v1/orgs'],
        ['org#frag', 'site'],
        ['org', 'si te'],
        ['org/sub', 'site'],
        ['org%2F..', 'site'],
    ])('rejects o=%p s=%p', async (o, s) => {
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o, s }, freshEvents()),
        });
        expect(response?.status).toBe(400);
    });

    it('rejects missing parameters', async () => {
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org' }, freshEvents()),
        });
        expect(response?.status).toBe(400);
    });

    it('accepts a valid batch', async () => {
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org_A-1', s: 'site_B-2' }, freshEvents(20)),
        });
        expect(response.status).toBe(204);
        expect(await response.text()).toBe('');
    });

    it('rejects a batch with too many events', async () => {
        const request = (count: number) =>
            serveProxyAnalyticsEvent({
                request: eventRequest({ o: 'org', s: 'site' }, freshEvents(count)),
            });
        expect((await request(200)).status).toBe(204);
        expect((await request(201)).status).toBe(413);
    });

    it('rejects a body whose declared length is over the cap', async () => {
        const body = 'x'.repeat(MAX_BODY_BYTES + 1);
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org', s: 'site' }, body, {
                'content-length': String(body.length),
            }),
        });
        expect(response?.status).toBe(413);
    });

    it('rejects a streamed body over the cap without a declared length', async () => {
        const chunk = new TextEncoder().encode('x'.repeat(16 * 1024));
        let sent = 0;
        const stream = new ReadableStream<Uint8Array>({
            pull(controller) {
                if (sent > MAX_BODY_BYTES * 4) {
                    controller.close();
                    return;
                }
                sent += chunk.byteLength;
                controller.enqueue(chunk);
            },
        });
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org', s: 'site' }, stream),
        });
        expect(response?.status).toBe(413);
        // The read stops shortly after the cap instead of draining the whole stream.
        expect(sent).toBeLessThanOrEqual(MAX_BODY_BYTES + 2 * chunk.byteLength);
    });

    it('accepts a body just under the cap', async () => {
        const base = freshEvents();
        const padding = ' '.repeat(MAX_BODY_BYTES - base.length);
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org', s: 'site' }, base + padding),
        });
        expect(response.status).toBe(204);
    });

    it.each([['not json'], ['{}'], ['{"events":"nope"}'], ['null'], ['{"events":[null]}']])(
        'rejects malformed body %p',
        async (body) => {
            const response = await serveProxyAnalyticsEvent({
                request: eventRequest({ o: 'org', s: 'site' }, body),
            });
            expect(response?.status).toBe(400);
        }
    );
});

describe('serveProxyAnalyticsEvent with a visitor token', () => {
    const PAGE_CLAIMS = { unsigned: { language: 'fr' } };
    const IN_AN_HOUR = Math.floor(Date.now() / 1000) + 3600;

    async function trackedClaims(args: { token: string; headers?: Record<string, string> }) {
        trackedEvents.length = 0;
        const body = JSON.stringify({
            events: [
                {
                    type: 'page_view',
                    timestamp: new Date().toISOString(),
                    session: { visitorAuthClaims: PAGE_CLAIMS },
                },
            ],
        });
        const response = await serveProxyAnalyticsEvent({
            request: eventRequest({ o: 'org', s: 'site' }, body, {
                'sec-fetch-site': 'same-origin',
                ...args.headers,
            }),
            visitorToken: args.token,
        });
        expect(response.status).toBe(204);
        return trackedEvents.map((event) => event.session.visitorAuthClaims);
    }

    it("adds the token's claims to the page's claims, without those that identify a person", async () => {
        const token = unsignedJWT({
            organization: 'Adyen',
            team: { name: 'Payments', contact: 'ops@adyen.com' },
            groups: ['admins'],
            sub: 'user_1',
            email: 'jane@adyen.com',
            name: 'Jane Doe',
            unsigned: { language: 'en' },
            iat: 1,
            exp: IN_AN_HOUR,
        });

        expect(await trackedClaims({ token })).toEqual([
            { ...PAGE_CLAIMS, organization: 'Adyen', team: { name: 'Payments' } },
        ]);
    });

    it.each([{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': '' }])(
        'leaves the claims out of a request that is not same-origin (%p)',
        async (headers) => {
            const token = unsignedJWT({ organization: 'Adyen', exp: IN_AN_HOUR });
            expect(await trackedClaims({ token, headers })).toEqual([PAGE_CLAIMS]);
        }
    );

    it.each([
        ['an expired token', unsignedJWT({ organization: 'Adyen', exp: 2 })],
        ['a payload that is not an object', unsignedJWT('Adyen')],
    ])('leaves the claims out of %s', async (_, token) => {
        expect(await trackedClaims({ token })).toEqual([PAGE_CLAIMS]);
    });
});
