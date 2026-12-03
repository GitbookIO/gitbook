import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test';

import { withVercelProtectionBypass } from './utils';

const SECRET = 'test-bypass-secret';

type Echo = {
    origin: string;
    method: string;
    body: string;
    bypass: string | null;
    authorization: string | null;
    cookie: string | null;
};

describe('Vercel protection bypass', () => {
    let deployment: ReturnType<typeof Bun.serve>;
    let thirdParty: ReturnType<typeof Bun.serve>;
    let savedEnv: { BASE_URL?: string; VERCEL_AUTOMATION_BYPASS_SECRET?: string };
    const bypassFetch = withVercelProtectionBypass(fetch);

    beforeAll(() => {
        thirdParty = Bun.serve({ port: 0, fetch: echo });
        deployment = Bun.serve({
            port: 0,
            fetch: (request) => {
                const url = new URL(request.url);
                if (url.pathname === '/to-third-party') {
                    return Response.redirect(new URL('/echo', thirdParty.url).href, 302);
                }
                if (url.pathname === '/to-same-origin') {
                    return Response.redirect(new URL('/echo', url).href, 307);
                }
                return echo(request);
            },
        });
    });

    afterAll(() => {
        deployment.stop(true);
        thirdParty.stop(true);
    });

    beforeEach(() => {
        savedEnv = {
            BASE_URL: process.env.BASE_URL,
            VERCEL_AUTOMATION_BYPASS_SECRET: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
        };
        process.env.BASE_URL = deployment.url.href;
        process.env.VERCEL_AUTOMATION_BYPASS_SECRET = SECRET;
    });

    afterEach(() => {
        for (const [name, value] of Object.entries(savedEnv)) {
            if (value === undefined) {
                delete process.env[name];
            } else {
                process.env[name] = value;
            }
        }
    });

    it('sends the secret to the deployment, across a same-origin redirect', async () => {
        const response = await bypassFetch(new URL('/to-same-origin', deployment.url), {
            method: 'POST',
            body: 'payload',
        });

        expect(await readEcho(response)).toEqual({
            origin: deployment.url.origin,
            method: 'POST',
            body: 'payload',
            bypass: SECRET,
            authorization: null,
            cookie: null,
        });
    });

    it('never sends the secret or caller credentials to another origin, even through a redirect', async () => {
        const direct = await bypassFetch(new URL('/echo', thirdParty.url));
        expect((await readEcho(direct)).bypass).toBeNull();

        const redirected = await bypassFetch(new URL('/to-third-party', deployment.url), {
            headers: {
                authorization: 'Bearer visitor-token',
                cookie: 'session=abc',
            },
        });
        expect(await readEcho(redirected)).toMatchObject({
            origin: thirdParty.url.origin,
            bypass: null,
            authorization: null,
            cookie: null,
        });
    });

    it('sends nothing when the secret is not set', async () => {
        delete process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

        const response = await bypassFetch(new URL('/echo', deployment.url));
        expect((await readEcho(response)).bypass).toBeNull();
    });
});

async function readEcho(response: Response) {
    return (await response.json()) as Echo;
}

async function echo(request: Request) {
    return Response.json({
        origin: new URL(request.url).origin,
        method: request.method,
        body: await request.text(),
        bypass: request.headers.get('x-vercel-protection-bypass'),
        authorization: request.headers.get('authorization'),
        cookie: request.headers.get('cookie'),
    } satisfies Echo);
}
