import { describe, expect, it } from 'bun:test';
import type { JwtPayload } from 'jwt-decode';
import { NextRequest, NextResponse } from 'next/server';

import { getVisitorAuthBasePath } from './data/visitor';
import {
    type ResponseCookies,
    getResponseCookiesForVisitorAuth,
    getVisitorAuthCookieMaxAge,
    getVisitorAuthCookieName,
    getVisitorAuthCookieValue,
    getVisitorCountry,
    getVisitorCountryCookieName,
    getVisitorCountryData,
    getVisitorCountryResponseCookie,
    getVisitorSelectCookieName,
    getVisitorSelectData,
    getVisitorSelectResponseCookie,
    getVisitorToken,
    getVisitorLogoutRejectionReason,
    getVisitorType,
    getVisitorUnsignedClaims,
    isRevalidationRequest,
    normalizeVisitorURL,
    serveVisitorCountryRequest,
} from './visitors';

describe('getVisitorAuthToken', () => {
    it('should return the token from the query parameters', () => {
        expect(
            getVisitorToken({
                cookies: [],
                headers: new Headers(),
                url: new URL('https://example.com?jwt_token=123'),
            })
        ).toEqual({ source: 'url', token: '123' });
    });

    it('should return a revalidation token for requests from the revalidation worker', () => {
        expect(
            getVisitorToken({
                cookies: [],
                headers: new Headers({
                    'User-Agent': 'GitBook-Open-Revalidation-Worker',
                }),
                url: new URL('https://example.com?jwt_token=123'),
            })
        ).toEqual({ source: 'revalidation', token: '123' });
    });

    it('should return the token from the cookie root basepath', () => {
        const visitorAuth = getVisitorToken({
            cookies: [
                {
                    name: getVisitorAuthCookieName('/'),
                    value: getVisitorAuthCookieValue('/', '123'),
                },
            ],
            headers: new Headers(),
            url: new URL('https://example.com'),
        });
        assertVisitorAuthCookieValue(visitorAuth);
        expect(visitorAuth.token).toEqual('123');
    });

    it('should return the token from the cookie root basepath for a sub-path', () => {
        const visitorAuth = getVisitorToken({
            cookies: [
                {
                    name: getVisitorAuthCookieName('/'),
                    value: getVisitorAuthCookieValue('/', '123'),
                },
            ],
            headers: new Headers(),
            url: new URL('https://example.com/hello/world'),
        });
        assertVisitorAuthCookieValue(visitorAuth);
        expect(visitorAuth.token).toEqual('123');
    });
    it('should return the closest token from the path', () => {
        const visitorAuth = getVisitorToken({
            cookies: [
                {
                    name: getVisitorAuthCookieName('/'),
                    value: getVisitorAuthCookieValue('/', 'no'),
                },
                {
                    name: getVisitorAuthCookieName('/hello/'),
                    value: getVisitorAuthCookieValue('/hello/', '123'),
                },
            ],
            headers: new Headers(),
            url: new URL('https://example.com/hello/world'),
        });
        assertVisitorAuthCookieValue(visitorAuth);
        expect(visitorAuth.token).toEqual('123');
    });

    it('should return the token from the cookie in a collection type url', () => {
        const visitorAuth = getVisitorToken({
            cookies: [
                {
                    name: getVisitorAuthCookieName('/hello/v/space1/'),
                    value: getVisitorAuthCookieValue('/hello/v/space1/', '123'),
                },
            ],
            headers: new Headers(),
            url: new URL('https://example.com/hello/v/space1/cool'),
        });
        assertVisitorAuthCookieValue(visitorAuth);
        expect(visitorAuth.token).toEqual('123');
    });

    it('should return undefined if no cookie and no query param', () => {
        expect(
            getVisitorToken({
                cookies: [],
                headers: new Headers(),
                url: new URL('https://example.com'),
            })
        ).toBeUndefined();
    });

    // For backwards compatibility
    it('should return the token from the cookie of a /v/ path when the url does not have /v/', () => {
        const visitorAuth = getVisitorToken({
            cookies: [
                {
                    name: getVisitorAuthCookieName('/'),
                    value: getVisitorAuthCookieValue('/', 'no'),
                },
                {
                    name: getVisitorAuthCookieName('/hello/v/space1/'),
                    value: getVisitorAuthCookieValue('/hello/v/space1/', 'gotcha'),
                },
            ],
            headers: new Headers(),
            url: new URL('https://example.com/hello/space1/cool'),
        });
        assertVisitorAuthCookieValue(visitorAuth);
        expect(visitorAuth.token).toEqual('gotcha');
    });

    describe('MCP', () => {
        it('should return token for MCP request when included in the auth header', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers({
                        Authorization: 'Bearer token-in-header',
                    }),
                    url: new URL('https://docs.acme.org/~gitbook/mcp'),
                })
            ).toEqual({
                source: 'visitor-oauth-protected',
                token: 'token-in-header',
            });
        });

        it('should return token for authenticated MCP request when included in the auth header', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers({
                        Authorization: 'Bearer token-in-header',
                    }),
                    url: new URL('https://docs.acme.org/~gitbook/mcp/auth'),
                })
            ).toEqual({
                source: 'visitor-oauth-protected',
                token: 'token-in-header',
            });
        });

        it('should return undefined for malformced auth header', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers({
                        Authorization: 'Bearer ',
                    }),
                    url: new URL('https://docs.acme.org/~gitbook/mcp'),
                })
            ).toBeUndefined();
        });

        it('should return undefined for empty auth header', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers({
                        Authorization: ' ',
                    }),
                    url: new URL('https://docs.acme.org/~gitbook/mcp'),
                })
            ).toBeUndefined();
        });

        it('should return undefined for auth header with different scheme', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers({
                        Authorization: 'Basic dXNlcjpwYXNz',
                    }),
                    url: new URL('https://docs.acme.org/~gitbook/mcp'),
                })
            ).toBeUndefined();
        });

        it('should return token for MCP request when included in the URL', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers(),
                    url: new URL('https://docs.acme.org/~gitbook/mcp?access_token=token-in-query'),
                })
            ).toEqual({
                source: 'visitor-oauth-protected',
                token: 'token-in-query',
            });
        });

        it('should return token for authenticated MCP request when included in the URL', () => {
            expect(
                getVisitorToken({
                    cookies: [],
                    headers: new Headers(),
                    url: new URL(
                        'https://docs.acme.org/~gitbook/mcp/auth?access_token=token-in-query'
                    ),
                })
            ).toEqual({
                source: 'visitor-oauth-protected',
                token: 'token-in-query',
            });
        });
    });
});

// The chunking mechanics themselves are covered in api-token-cookie.test.ts;
// these tests cover the wiring into the visitor auth cookie.
describe('getResponseCookiesForVisitorAuth write policy', () => {
    const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const token = `${base64url({ alg: 'none' })}.${base64url({ exp: 2_000_000_000 })}.sig`;

    const requestHeaders = new Headers();

    it('persists a token that arrived in the URL', () => {
        const visitorTokenLookup = { source: 'url', token } as const;
        expect(
            getResponseCookiesForVisitorAuth({ basePath: '/', visitorTokenLookup, requestHeaders })
        ).toHaveLength(1);
    });

    it('only accepts a token that arrived in the URL', () => {
        const fromVACookie = { source: 'visitor-auth-cookie', basePath: '/', token } as const;
        const fromCustomCookie = { source: 'gitbook-visitor-cookie', token } as const;

        const buildFromVACookie = () =>
            getResponseCookiesForVisitorAuth({
                basePath: '/',
                // @ts-expect-error a token read back from a VA cookie must never be persisted again
                visitorTokenLookup: fromVACookie,
                requestHeaders,
            });
        const buildFromCustom = () =>
            getResponseCookiesForVisitorAuth({
                basePath: '/',
                // @ts-expect-error a custom visitor cookie is owned by the customer's backend
                visitorTokenLookup: fromCustomCookie,
                requestHeaders,
            });

        expect([buildFromVACookie, buildFromCustom]).toHaveLength(2);
    });

    it('partitions the cookie only inside an iframe, and clears both kinds', async () => {
        const env = process.env as Record<string, string | undefined>;
        const previousEnv = env.NODE_ENV;
        env.NODE_ENV = 'production';
        // A fresh module instance, as `NODE_ENV` is read once at import.
        const visitors = (await import(`./visitors?${'production'}`).finally(() => {
            env.NODE_ENV = previousEnv;
        })) as typeof import('./visitors');

        const setCookie = (secFetchDest: string) => {
            const response = new NextResponse();
            for (const cookie of visitors.getResponseCookiesForVisitorAuth({
                basePath: '/',
                visitorTokenLookup: { source: 'url', token },
                requestHeaders: new Headers({ 'sec-fetch-dest': secFetchDest }),
            })) {
                response.cookies.set(cookie.name, cookie.value, cookie.options);
            }
            return response.headers.get('set-cookie');
        };
        expect(setCookie('iframe')).toContain('Partitioned');
        expect(setCookie('document')).not.toContain('Partitioned');

        const clear = `${getVisitorAuthCookieName('/')}=; Path=/; Max-Age=0; Secure; SameSite=None`;
        expect(visitors.getVisitorAuthClearCookieHeaders('/')).toEqual([
            `${clear}; Partitioned`,
            clear,
        ]);
    });
});

describe('getResponseCookiesForVisitorAuth chunking', () => {
    const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

    // Build a decodable JWT of an arbitrary length by padding the signature part.
    const makeJwt = (length = 200) => {
        const jwt = `${base64url({ alg: 'none' })}.${base64url({ exp: 2_000_000_000 })}.`;
        return jwt.padEnd(length, 's');
    };

    const write = (basePath: string, token: string, previous: ResponseCookies = []) =>
        getResponseCookiesForVisitorAuth({
            basePath,
            visitorTokenLookup: { source: 'url', token },
            requestCookies: previous,
            requestHeaders: new Headers(),
        });

    const read = (cookies: ResponseCookies, urlPath = '/') =>
        getVisitorToken({
            cookies,
            headers: new Headers(),
            url: new URL(`https://example.com${urlPath}`),
        });

    it('keeps small tokens in a single cookie', () => {
        const token = makeJwt();
        const cookies = write('/', token);

        expect(cookies).toHaveLength(1);
        expect(cookies[0]?.value).toBe(getVisitorAuthCookieValue('/', token));
        expect(read(cookies)).toEqual({ source: 'visitor-auth-cookie', basePath: '/', token });
    });

    it('round-trips an oversized token through chunked cookies', () => {
        const token = makeJwt(9_000);
        const cookies = write('/', token);

        expect(cookies).toHaveLength(4); // chunk-count marker + 3 chunks
        for (const cookie of cookies) {
            expect(cookie.options).toMatchObject({ httpOnly: true });
            expect(cookie.options?.maxAge).toBeGreaterThan(0);
        }
        expect(read(cookies)).toEqual({ source: 'visitor-auth-cookie', basePath: '/', token });
    });

    it('treats a missing chunk as no token', () => {
        const cookies = write('/', makeJwt(9_000));
        const chunkName = `${getVisitorAuthCookieName('/')}-1`;
        expect(cookies.some(({ name }) => name === chunkName)).toBe(true);

        expect(read(cookies.filter(({ name }) => name !== chunkName))).toBeUndefined();
    });

    it('expires stale chunks when a smaller token is written', () => {
        const cookies = write('/', makeJwt(), write('/', makeJwt(9_000)));

        const staleChunks = cookies.filter(({ options }) => options?.maxAge === 0);
        expect(staleChunks.map(({ name }) => name)).toEqual(
            [0, 1, 2].map((index) => `${getVisitorAuthCookieName('/')}-${index}`)
        );
    });

    it('scopes chunked cookies to the base path', () => {
        const token = makeJwt(9_000);
        const cookies = write('/hello/', token);

        expect(read(cookies, '/hello/world')).toEqual({
            source: 'visitor-auth-cookie',
            basePath: '/hello/',
            token,
        });
        expect(read(cookies, '/other/page')).toBeUndefined();
    });
});

describe('getVisitorAuthCookieMaxAge', () => {
    const ONE_MINUTE_IN_SECONDS = 60;

    it('returns the max age of 7 days if token expires in 7 days', () => {
        const SEVEN_DAYS_IN_SECONDS = 7 * 24 * 60 * 60;
        const now = Math.floor(Date.now() / 1000);
        const decoded: JwtPayload = { exp: now + SEVEN_DAYS_IN_SECONDS };

        expect(getVisitorAuthCookieMaxAge(decoded)).toBe(SEVEN_DAYS_IN_SECONDS);
    });

    it('returns the max age of 30 days if token expires in 30 days', () => {
        const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;
        const now = Math.floor(Date.now() / 1000);
        const decoded: JwtPayload = { exp: now + THIRTY_DAYS_IN_SECONDS };

        expect(getVisitorAuthCookieMaxAge(decoded)).toBe(THIRTY_DAYS_IN_SECONDS);
    });

    it('returns the minimum max age of 60 seconds if token has already expired', () => {
        const now = Math.floor(Date.now() / 1000);
        const decoded: JwtPayload = { exp: now - 1000 };

        expect(getVisitorAuthCookieMaxAge(decoded)).toBe(ONE_MINUTE_IN_SECONDS);
    });

    it('returns the minimum max age of 60 seconds if token expires in less than 60 seconds', () => {
        const now = Math.floor(Date.now() / 1000);
        const decoded: JwtPayload = { exp: now + 30 }; // Expires in 30 seconds

        expect(getVisitorAuthCookieMaxAge(decoded)).toBe(ONE_MINUTE_IN_SECONDS);
    });

    it('returns the correct value if expiry is in the future but more than 60 seconds', () => {
        const now = Math.floor(Date.now() / 1000);
        const decoded: JwtPayload = { exp: now + 300 }; // Expires in 5 minutes

        expect(getVisitorAuthCookieMaxAge(decoded)).toBe(300);
    });
});

function assertVisitorAuthCookieValue(
    value: unknown
): asserts value is { source: 'visitor-auth-cookie'; basePath: string; token: string } {
    if (
        value &&
        typeof value === 'object' &&
        'source' in value &&
        value.source === 'visitor-auth-cookie'
    ) {
        return;
    }

    throw new Error('Expected a VisitorAuthCookieValue');
}

describe('getVisitorUnsignedClaims', () => {
    it('should merge claims from multiple public cookies', () => {
        const cookies = [
            {
                name: 'gitbook-visitor-public-bucket',
                value: JSON.stringify({ bucket: { flags: { SITE_AI: true, SITE_PREVIEW: true } } }),
            },
            {
                name: 'gitbook-visitor-public-launchdarkly',
                value: JSON.stringify({
                    launchdarkly: { flags: { ALPHA: true, API: true } },
                }),
            },
        ];

        const url = new URL('https://example.com/');
        const claims = getVisitorUnsignedClaims({ cookies, url });

        expect(claims.all).toStrictEqual({
            bucket: { flags: { SITE_AI: true, SITE_PREVIEW: true } },
            launchdarkly: { flags: { ALPHA: true, API: true } },
        });
    });

    it('should parse visitor.* query params with simple types', () => {
        const url = new URL(
            'https://example.com/?visitor.isEnterprise=true&visitor.language=fr&visitor.country=fr'
        );

        const claims = getVisitorUnsignedClaims({ cookies: [], url });

        expect(claims.all).toStrictEqual({
            isEnterprise: true,
            language: 'fr',
            country: 'fr',
        });
        expect(claims.fromVisitorParams).toStrictEqual({
            isEnterprise: true,
            language: 'fr',
            country: 'fr',
        });
    });

    it('should ignore params that do not match visitor.* convention', () => {
        const url = new URL('https://example.com/?visitor.isEnterprise=true&otherParam=true');

        const claims = getVisitorUnsignedClaims({ cookies: [], url });

        expect(claims.all).toStrictEqual({
            isEnterprise: true,
            // otherParam is not present
        });
        expect(claims.fromVisitorParams).toStrictEqual({
            isEnterprise: true,
        });
    });

    it('should support nested query param keys via dot notation', () => {
        const url = new URL(
            'https://example.com/?visitor.isEnterprise=true&visitor.flags.ALPHA=true&visitor.flags.API=false'
        );

        const claims = getVisitorUnsignedClaims({ cookies: [], url });

        expect(claims.all).toStrictEqual({
            isEnterprise: true,
            flags: {
                ALPHA: true,
                API: false,
            },
        });
        expect(claims.fromVisitorParams).toStrictEqual({
            isEnterprise: true,
            flags: {
                ALPHA: true,
                API: false,
            },
        });
    });

    it('should ignore invalid JSON in cookie values', () => {
        const cookies = [
            {
                name: 'gitbook-visitor-public',
                value: '{not: "json"}',
            },
        ];
        const url = new URL('https://example.com/');
        const claims = getVisitorUnsignedClaims({ cookies, url });

        expect(claims.all).toStrictEqual({});
    });

    it('should merge claims from cookies and visitor.* query params', () => {
        const cookies = [
            {
                name: 'gitbook-visitor-public',
                value: JSON.stringify({ role: 'admin', language: 'fr' }),
            },
            {
                name: 'gitbook-visitor-public-bucket',
                value: JSON.stringify({ bucket: { flags: { SITE_AI: true, SITE_PREVIEW: true } } }),
            },
        ];
        const url = new URL(
            'https://example.com/?visitor.isEnterprise=true&visitor.flags.ALPHA=true&visitor.flags.API=false&visitor.bucket.flags.HELLO=false'
        );

        const claims = getVisitorUnsignedClaims({ cookies, url });

        expect(claims.all).toStrictEqual({
            role: 'admin',
            language: 'fr',
            bucket: {
                flags: { HELLO: false, SITE_AI: true, SITE_PREVIEW: true },
            },
            isEnterprise: true,
            flags: {
                ALPHA: true,
                API: false,
            },
        });

        expect(claims.fromVisitorParams).toStrictEqual({
            bucket: {
                flags: { HELLO: false },
            },
            isEnterprise: true,
            flags: {
                ALPHA: true,
                API: false,
            },
        });
    });

    it('should ignore query params with reserved prototype keys without mutating Object.prototype', () => {
        try {
            const url = new URL(
                'https://example.com/?visitor.__proto__.polluted=1&visitor.constructor.prototype.polluted=1&visitor.a.__proto__.polluted=1&visitor.a.prototype.polluted=1&visitor.user.plan=pro'
            );

            const claims = getVisitorUnsignedClaims({ cookies: [], url });

            expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
            expect(Object.getPrototypeOf(claims.all)).toBe(Object.prototype);
            expect(Object.getPrototypeOf(claims.fromVisitorParams)).toBe(Object.prototype);
            expect(claims.all).toStrictEqual({ user: { plan: 'pro' } });
            expect(claims.fromVisitorParams).toStrictEqual({ user: { plan: 'pro' } });
        } finally {
            delete (Object.prototype as Record<string, unknown>).polluted;
        }
    });

    it('should strip reserved keys from public cookie JSON and query JSON values', () => {
        try {
            const cookies = [
                {
                    name: 'gitbook-visitor-public',
                    value: '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"role":"admin","nested":{"prototype":{"x":1},"items":[{"__proto__":{"polluted":true},"id":1}]}}',
                },
            ];
            const url = new URL(
                `https://example.com/?visitor.profile=${encodeURIComponent('{"__proto__":{"polluted":true},"constructor":{"x":1},"tier":"pro"}')}`
            );

            const claims = getVisitorUnsignedClaims({ cookies, url });

            expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
            expect(Object.getPrototypeOf(claims.all)).toBe(Object.prototype);
            expect(Object.getPrototypeOf(claims.all.profile)).toBe(Object.prototype);
            expect('polluted' in claims.all).toBe(false);
            expect(claims.all).toStrictEqual({
                role: 'admin',
                nested: { items: [{ id: 1 }] },
                profile: { tier: 'pro' },
            });
            expect(claims.fromVisitorParams).toStrictEqual({
                profile: { tier: 'pro' },
            });
        } finally {
            delete (Object.prototype as Record<string, unknown>).polluted;
        }
    });
});

describe('normalizeVisitorURL', () => {
    it('should strip the jwt_token param when present in the URL', () => {
        const url = new URL('https://docs.example.com/?jwt_token=fake-token');
        expect(normalizeVisitorURL(url).toString()).toBe('https://docs.example.com/');
    });

    it('should strip the visitor.* params when present in the URL', () => {
        const url = new URL(
            'https://docs.example.com/?visitor.isBetaUser=true&visitor.language=fr'
        );
        expect(normalizeVisitorURL(url).toString()).toBe('https://docs.example.com/');
    });

    it('should strip both jwt_token and visitor.* params when present in the URL', () => {
        const url = new URL(
            'https://docs.example.com/?jwt_token=fake-token&visitor.isBetaUser=true&visitor.language=fr'
        );
        expect(normalizeVisitorURL(url).toString()).toBe('https://docs.example.com/');
    });

    it('should strip the gitbook.select.* params', () => {
        const url = new URL('https://docs.example.com/page?gitbook.select.edition=saas&q=a');
        expect(normalizeVisitorURL(url).toString()).toBe('https://docs.example.com/page?q=a');
    });

    it('should leave other params like q or ask untouched', () => {
        const url1 = new URL('https://docs.example.com/?q=search');
        expect(normalizeVisitorURL(url1).toString()).toBe('https://docs.example.com/?q=search');

        const url2 = new URL('https://docs.example.com/?ask=this+is+a+question');
        expect(normalizeVisitorURL(url2).toString()).toBe(
            'https://docs.example.com/?ask=this+is+a+question'
        );
    });
});

describe('getVisitorType', () => {
    const requestWith = (headers: Record<string, string>) => ({ headers: new Headers(headers) });

    it('should classify a known AI agent user-agent as "agent"', () => {
        expect(
            getVisitorType(
                requestWith({
                    'user-agent':
                        'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)',
                })
            )
        ).toBe('agent');
        expect(getVisitorType(requestWith({ 'user-agent': 'ClaudeBot/1.0' }))).toBe('agent');
    });

    it('should classify a request with a Signature-Agent header as "agent"', () => {
        expect(
            getVisitorType(
                requestWith({
                    'user-agent': 'SomeClient/1.0',
                    'signature-agent': '"https://chatgpt.com"',
                })
            )
        ).toBe('agent');
    });

    it('should classify a normal browser user-agent as "human"', () => {
        expect(
            getVisitorType(
                requestWith({
                    'user-agent':
                        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
                    'sec-fetch-mode': 'navigate',
                })
            )
        ).toBe('human');
    });

    it('should default to "human" when the user-agent is missing or empty', () => {
        expect(getVisitorType(requestWith({}))).toBe('human');
        expect(getVisitorType(requestWith({ 'user-agent': '' }))).toBe('human');
    });
});

describe('isRevalidationRequest', () => {
    it('should detect the revalidation worker regardless of casing', () => {
        expect(
            isRevalidationRequest(new Headers({ 'User-Agent': 'GitBook-Open-Revalidation-Worker' }))
        ).toBe(true);
    });

    it('should not detect a regular request', () => {
        expect(isRevalidationRequest(new Headers({ 'User-Agent': 'Mozilla/5.0' }))).toBe(false);
        expect(isRevalidationRequest(new Headers())).toBe(false);
    });
});

describe('getVisitorCountry', () => {
    const requestWith = (headers: Record<string, string>) => ({ headers: new Headers(headers) });

    it('should prefer the OpenNext country header', () => {
        expect(
            getVisitorCountry(
                requestWith({ 'x-open-next-country': 'FR', 'x-vercel-ip-country': 'US' })
            )
        ).toBe('FR');
    });

    it('should fall back to the Vercel country header', () => {
        expect(getVisitorCountry(requestWith({ 'x-vercel-ip-country': 'US' }))).toBe('US');
    });

    it('should normalize the country code to uppercase', () => {
        expect(getVisitorCountry(requestWith({ 'x-open-next-country': ' fr ' }))).toBe('FR');
    });

    it.each(['XX', 'T1', 'FRA', 'F', ''])('should ignore the invalid country code %p', (value) => {
        expect(getVisitorCountry(requestWith({ 'x-open-next-country': value }))).toBeUndefined();
    });

    it('should return undefined when no country header is present', () => {
        expect(getVisitorCountry(requestWith({}))).toBeUndefined();
    });

    it('should prefer the forwarded country header on revalidation requests', () => {
        expect(
            getVisitorCountry(
                requestWith({
                    'user-agent': 'gitbook-open-revalidation-worker',
                    'x-gitbook-country': 'DE',
                    'x-open-next-country': 'FR',
                })
            )
        ).toBe('DE');
    });

    it('should ignore the forwarded country header outside revalidation requests', () => {
        expect(
            getVisitorCountry(
                requestWith({ 'x-gitbook-country': 'DE', 'x-open-next-country': 'FR' })
            )
        ).toBe('FR');
        expect(getVisitorCountry(requestWith({ 'x-gitbook-country': 'DE' }))).toBeUndefined();
    });

    it('should fall back to geolocation headers on revalidation requests without a forwarded country', () => {
        expect(
            getVisitorCountry(
                requestWith({
                    'user-agent': 'gitbook-open-revalidation-worker',
                    'x-open-next-country': 'FR',
                })
            )
        ).toBe('FR');
    });
});

describe('getVisitorCountryData', () => {
    const revalidationHeaders = new Headers({
        'user-agent': 'GitBook-Open-Revalidation-Worker',
        'x-gitbook-country': 'DE',
    });
    const detectedHeaders = () => new Headers({ 'x-open-next-country': 'FR' });
    const countryCookie = { name: getVisitorCountryCookieName('/docs/'), value: 'JP' };

    it('sends the detected country without a choice', () => {
        expect(
            getVisitorCountryData({
                cookies: [],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs'),
            })
        ).toEqual({ country: 'FR', chosen: undefined, choiceFromParam: undefined });
    });

    it('reads the country from the gitbook.country param', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs?gitbook.country=us'),
            })
        ).toEqual({ country: 'US', chosen: 'US', choiceFromParam: { country: 'US' } });
    });

    it('clears the choice with an empty gitbook.country param', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs?gitbook.country='),
            })
        ).toEqual({ country: 'FR', chosen: undefined, choiceFromParam: { country: undefined } });
    });

    it("ignores another site's choice on the same host", () => {
        expect(
            getVisitorCountryData({
                cookies: [{ name: getVisitorCountryCookieName('/other/'), value: 'JP' }],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs/page'),
            }).chosen
        ).toBeUndefined();
    });

    it('skips an invalid choice for a more specific base path', () => {
        expect(
            getVisitorCountryData({
                cookies: [
                    { name: getVisitorCountryCookieName('/docs/'), value: 'XX' },
                    { name: getVisitorCountryCookieName('/'), value: 'US' },
                ],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs/page'),
            }).chosen
        ).toBe('US');
    });

    it('reads back the choice written for a proxied site', () => {
        const url = new URL('https://proxy.gitbook.site/site/site_abc/docs/page');
        const basePath = getVisitorAuthBasePath(url, { siteBasePath: '/docs/' });

        expect(
            getVisitorCountryData({
                cookies: [{ name: getVisitorCountryCookieName(basePath), value: 'JP' }],
                headers: detectedHeaders(),
                url,
            }).chosen
        ).toBe('JP');
    });

    it('prefers the choice of the most specific base path', () => {
        expect(
            getVisitorCountryData({
                cookies: [{ name: getVisitorCountryCookieName('/'), value: 'US' }, countryCookie],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs/page'),
            }).chosen
        ).toBe('JP');
    });

    it('replaces the detected country with the one from the cookie', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs'),
            })
        ).toEqual({ country: 'JP', chosen: 'JP', choiceFromParam: undefined });
    });

    it('uses the chosen country when none is detected', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: new Headers(),
                url: new URL('https://example.com/docs'),
            }).country
        ).toBe('JP');
    });

    it.each(['XX', 'T1', 'ZZ', 'FRA', 'F', '1A', 'é', ' '])(
        'ignores the invalid country %p',
        (value) => {
            expect(
                getVisitorCountryData({
                    cookies: [{ name: getVisitorCountryCookieName('/docs/'), value }],
                    headers: detectedHeaders(),
                    url: new URL('https://example.com/docs'),
                })
            ).toEqual({ country: 'FR', chosen: undefined, choiceFromParam: undefined });

            const fromParam = getVisitorCountryData({
                cookies: [],
                headers: detectedHeaders(),
                url: new URL(
                    `https://example.com/docs?gitbook.country=${encodeURIComponent(value)}`
                ),
            });
            expect(fromParam.country).toBe('FR');
            expect(fromParam.chosen).toBeUndefined();
        }
    );

    it('keeps the saved choice when the gitbook.country param is invalid', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: detectedHeaders(),
                url: new URL('https://example.com/docs?gitbook.country=Europe'),
            })
        ).toEqual({ country: 'JP', chosen: 'JP', choiceFromParam: undefined });
    });

    it('ignores the param and cookie on revalidation requests', () => {
        expect(
            getVisitorCountryData({
                cookies: [countryCookie],
                headers: revalidationHeaders,
                url: new URL('https://example.com/docs?gitbook.country=US'),
            })
        ).toEqual({ country: 'DE', chosen: undefined, choiceFromParam: undefined });
    });

    it('leaves visitor.country to the unsigned claims', () => {
        const url = new URL('https://example.com/docs?visitor.country=fr');

        expect(
            getVisitorCountryData({ cookies: [], headers: detectedHeaders(), url }).chosen
        ).toBeUndefined();
        expect(getVisitorUnsignedClaims({ cookies: [], url }).all).toEqual({ country: 'fr' });
    });

    it('keeps the country out of the unsigned claims but strips it from the URL', () => {
        const url = new URL('https://example.com/docs?gitbook.country=US&visitor.plan=pro&page=2');

        expect(getVisitorUnsignedClaims({ cookies: [], url })).toEqual({
            all: { plan: 'pro' },
            fromVisitorParams: { plan: 'pro' },
        });
        expect(normalizeVisitorURL(url).toString()).toBe('https://example.com/docs?page=2');
    });
});

describe('getVisitorCountryResponseCookie', () => {
    it('persists the choice in a cookie scoped to the site', () => {
        expect(
            getVisitorCountryResponseCookie({
                siteBasePath: '/docs/',
                country: 'US',
                headers: new Headers(),
            })
        ).toMatchObject({
            name: getVisitorCountryCookieName('/docs/'),
            value: 'US',
            options: { path: '/', sameSite: 'lax', maxAge: 365 * 24 * 60 * 60 },
        });
    });

    it('clears the choice', () => {
        expect(
            getVisitorCountryResponseCookie({
                siteBasePath: '/docs/',
                country: undefined,
                headers: new Headers(),
            })
        ).toMatchObject({ value: '', options: { maxAge: 0 } });
    });

    it('names the cookie the same with or without slashes around the base path', () => {
        expect(getVisitorCountryCookieName('docs')).toBe(getVisitorCountryCookieName('/docs/'));
    });
});

describe('serveVisitorCountryRequest', () => {
    it('returns the detected and chosen countries without caching', async () => {
        const request = new NextRequest('https://example.com/docs/~gitbook/visitor/country', {
            headers: {
                'x-open-next-country': 'fr',
                cookie: `${getVisitorCountryCookieName('/docs/')}=JP`,
            },
        });

        const response = serveVisitorCountryRequest(request, request.nextUrl);

        expect(response.headers.get('cache-control')).toBe('private, no-store');
        expect(JSON.parse(await response.text())).toEqual({ detected: 'FR', chosen: 'JP' });
    });
});

describe('getVisitorLogoutRejectionReason', () => {
    it.each(['no-cors', 'cors', 'same-origin', ''])('refuses the %p fetch mode', (mode) => {
        expect(getVisitorLogoutRejectionReason(fetchMetadata('same-origin', mode, 'empty'))).toBe(
            'non-navigation'
        );
    });

    it.each(['cross-site', 'same-site', null])('refuses a frame embedded from %p', (site) => {
        expect(getVisitorLogoutRejectionReason(fetchMetadata(site, 'navigate', 'iframe'))).toBe(
            'cross-origin-iframe'
        );
    });

    it.each(['image', 'object', 'embed', 'empty', ''])(
        'refuses a %p destination even when Sec-Fetch-Mode is absent',
        (dest) => {
            expect(getVisitorLogoutRejectionReason(fetchMetadata('cross-site', null, dest))).toBe(
                'non-document-destination'
            );
        }
    );

    it('allows a same-origin frame navigation', () => {
        expect(
            getVisitorLogoutRejectionReason(fetchMetadata('same-origin', 'navigate', 'iframe'))
        ).toBeNull();
    });

    it.each(['same-origin', 'none', 'cross-site', 'same-site'])(
        'allows a top-level navigation from %p',
        (site) => {
            expect(
                getVisitorLogoutRejectionReason(fetchMetadata(site, 'navigate', 'document'))
            ).toBeNull();
        }
    );

    it('allows clients that send no Fetch Metadata', () => {
        expect(getVisitorLogoutRejectionReason(new Headers())).toBeNull();
    });
});

function fetchMetadata(site: string | null, mode: string | null, dest: string | null) {
    const headers = new Headers();
    if (site !== null) {
        headers.set('sec-fetch-site', site);
    }
    if (mode !== null) {
        headers.set('sec-fetch-mode', mode);
    }
    if (dest !== null) {
        headers.set('sec-fetch-dest', dest);
    }
    return headers;
}

describe('getVisitorSelectData', () => {
    const headers = () => new Headers();
    const selectCookie = (choices: unknown, basePath = '/docs/') => ({
        name: getVisitorSelectCookieName(basePath),
        value: JSON.stringify(choices),
    });

    it('reads the saved choices of the most specific base path', () => {
        expect(
            getVisitorSelectData({
                cookies: [
                    selectCookie({ edition: 'saas' }),
                    selectCookie({ edition: 'on-prem' }, '/'),
                ],
                headers: headers(),
                url: new URL('https://example.com/docs/page'),
            })
        ).toEqual({ choices: { edition: 'saas' }, choicesToSave: undefined });
    });

    it('saves a choice from the URL beside the saved ones', () => {
        const { choices, choicesToSave } = getVisitorSelectData({
            cookies: [selectCookie({ edition: 'saas', os: 'macos' })],
            headers: headers(),
            url: new URL('https://example.com/docs/page?gitbook.select.edition=on-prem'),
        });
        expect(choices).toEqual({ os: 'macos', edition: 'on-prem' });
        expect(choicesToSave).toEqual(choices);
    });

    it('clears a choice with an empty param', () => {
        expect(
            getVisitorSelectData({
                cookies: [selectCookie({ edition: 'saas' })],
                headers: headers(),
                url: new URL('https://example.com/docs/page?gitbook.select.edition='),
            })
        ).toEqual({ choices: {}, choicesToSave: {} });
    });

    it('drops malformed keys and slugs, from the cookie and the URL', () => {
        expect(
            getVisitorSelectData({
                cookies: [
                    {
                        name: getVisitorSelectCookieName('/docs/'),
                        value: '{"__proto__":{"admin":true},"os":1,"edition":"saas","a-b":"x"}',
                    },
                ],
                headers: headers(),
                url: new URL('https://example.com/docs/page?gitbook.select.constructor=x'),
            })
        ).toEqual({ choices: { edition: 'saas' }, choicesToSave: undefined });
    });

    it('keeps the most recent choices under the cap', () => {
        const saved = Object.fromEntries(
            Array.from({ length: 20 }, (_, index) => [`key${index}`, 'value'])
        );
        const { choices } = getVisitorSelectData({
            cookies: [selectCookie(saved)],
            headers: headers(),
            url: new URL('https://example.com/docs/page?gitbook.select.latest=value'),
        });
        expect(Object.keys(choices)).toHaveLength(20);
        expect(choices.key0).toBeUndefined();
        expect(choices.latest).toBe('value');
    });

    it('keeps the most recent choices that fit in the encoded cookie', () => {
        const slug = '版'.repeat(64);
        const saved = Object.fromEntries(
            Array.from({ length: 7 }, (_, index) => [`key${index}`, slug])
        );
        const { choicesToSave } = getVisitorSelectData({
            cookies: [selectCookie(saved)],
            headers: headers(),
            url: new URL(`https://example.com/docs/page?gitbook.select.latest=${slug}`),
        });
        const cookie = getVisitorSelectResponseCookie({
            siteBasePath: '/docs',
            choices: choicesToSave ?? {},
            headers: headers(),
        });
        expect(encodeURIComponent(cookie.value).length).toBeLessThanOrEqual(4000);
        expect(choicesToSave?.key0).toBeUndefined();
        expect(choicesToSave?.latest).toBe(slug);
    });

    it('ignores choices on revalidation requests', () => {
        expect(
            getVisitorSelectData({
                cookies: [selectCookie({ edition: 'saas' })],
                headers: new Headers({ 'user-agent': 'GitBook-Open-Revalidation-Worker' }),
                url: new URL('https://example.com/docs/page?gitbook.select.edition=on-prem'),
            })
        ).toEqual({ choices: {}, choicesToSave: undefined });
    });

    it('ranks choices between public cookies and visitor.* params in the claims', () => {
        const { choices } = getVisitorSelectData({
            cookies: [selectCookie({ edition: 'saas', os: 'linux' })],
            headers: headers(),
            url: new URL('https://example.com/docs/page'),
        });
        const claims = getVisitorUnsignedClaims({
            cookies: [
                {
                    name: 'gitbook-visitor-public',
                    value: JSON.stringify({ edition: 'cloud', plan: 'pro' }),
                },
            ],
            url: new URL('https://example.com/docs/page?visitor.os=windows'),
            selectChoices: choices,
        });
        expect(claims.all).toEqual({ edition: 'saas', plan: 'pro', os: 'windows' });
    });
});

describe('getVisitorSelectResponseCookie', () => {
    it('saves the choices for a year, or clears the cookie without any', () => {
        const save = getVisitorSelectResponseCookie({
            siteBasePath: '/docs',
            choices: { edition: 'saas' },
            headers: new Headers(),
        });
        expect(save.name).toBe(getVisitorSelectCookieName('/docs/'));
        expect(JSON.parse(save.value)).toEqual({ edition: 'saas' });
        expect(save.options?.maxAge).toBe(365 * 24 * 60 * 60);

        const clear = getVisitorSelectResponseCookie({
            siteBasePath: '/docs',
            choices: {},
            headers: new Headers(),
        });
        expect(clear.value).toBe('');
        expect(clear.options?.maxAge).toBe(0);
    });
});
