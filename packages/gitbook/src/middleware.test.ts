import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import * as nextCache from 'next/cache';
import {
    MutableRequestCookiesAdapter,
    RequestCookiesAdapter,
} from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import * as nextHeaders from 'next/headers';
import { NextRequest } from 'next/server';
import { createHmac } from 'node:crypto';

import { middleware } from './middleware';
import { getPagePathFromParams, getSiteURLDataFromParams } from '@/app/utils';
import { fetchSiteContextByURLLookup, getBaseContext } from '@/lib/context';
import { getVisitorAuthBasePath } from '@/lib/data/visitor';
import * as env from '@/lib/env';
import { GITBOOK_API_URL } from '@/lib/env';
import * as gitbookURLSignature from '@/lib/gitbook-url-signature';
import { MiddlewareHeaders } from '@/lib/middleware';
import { removeTrailingSlash } from '@/lib/paths';
import {
    getPathScopedCookieName,
    getVisitorAuthCookieName,
    getVisitorAuthCookieValue,
    getVisitorToken,
} from '@/lib/visitors';

const PATH = '/~gitbook/search-direct/orgs/org_1/sites/site-1';
const PASS_HEADER = 'x-gitbook-search-pass';
const SEARCH_PASS =
    'eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIiwidHlwIjoic2l0ZS1zZWFyY2gtcGFzcytqd3QifQ..AAAAAAAAAAAAAAAA.AAAA.AAAAAAAAAAAAAAAAAAAAAA';

const SIGNING_SECRET = 'test-secret';

function signGitBookURL(url: string) {
    return createHmac('sha256', SIGNING_SECRET).update(url).digest('hex');
}

function signedGitBookURLHeaders(url: string) {
    return { 'x-gitbook-url': url, 'x-gitbook-url-signature': signGitBookURL(url) };
}

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let secretSpy: ReturnType<typeof spyOn<typeof gitbookURLSignature, 'getGitBookURLSigningSecret'>>;

beforeEach(() => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null));
    secretSpy = spyOn(gitbookURLSignature, 'getGitBookURLSigningSecret').mockReturnValue(
        SIGNING_SECRET
    );
});

afterEach(() => {
    fetchSpy.mockRestore();
    secretSpy.mockRestore();
});

describe('direct site search middleware', () => {
    it.each([
        ['https://hosted.gitbook.io', '', ''],
        ['https://proxy.gitbook.site', '/sites/site-1', '/'],
    ])('forwards a search from %s%s%s directly to GBX', async (host, prefix, suffix) => {
        fetchSpy.mockResolvedValueOnce(
            Response.json(
                { items: [] },
                {
                    status: 429,
                    headers: {
                        'cache-control': 'public, max-age=600',
                        'set-cookie': 'upstream=1',
                        'retry-after': '3',
                        'x-ratelimit-scope': 'site',
                        'x-ratelimit-reset': '123',
                    },
                }
            )
        );
        const body = '{"query":"tokens"}';
        const request = new NextRequest('https://origin.example.com/ignored?ignored=1', {
            method: 'POST',
            body: new TextEncoder().encode(body),
            headers: {
                ...signedGitBookURLHeaders(`${host}${prefix}${PATH}${suffix}?also-ignored=1`),
                'x-gitbook-ip': '192.0.2.1',
                'cf-connecting-ip': '192.0.2.2',
                'x-forwarded-for': '192.0.2.3',
                'content-type': 'text/plain',
                'user-agent': 'Mozilla/5.0',
                [PASS_HEADER]: SEARCH_PASS,
                cookie: 'session=1',
                authorization: 'Bearer incoming-token',
            },
        });
        const response = await middleware(request);

        expect(fetchSpy).toHaveBeenCalledTimes(1);
        const [url, init] = fetchSpy.mock.calls[0] ?? [];
        expect(String(url)).toBe(
            `${removeTrailingSlash(GITBOOK_API_URL)}/v1/orgs/org_1/sites/site-1/search`
        );
        expect(init).toMatchObject({ method: 'POST', redirect: 'manual', duplex: 'half' });
        expect(init?.body).toBe(request.body);
        expect(await new Response(init?.body).text()).toBe(body);
        expect(Object.fromEntries(new Headers(init?.headers))).toEqual({
            authorization: `Bearer ${SEARCH_PASS}`,
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0',
            'x-forwarded-for': '192.0.2.1',
        });
        expect(response.status).toBe(429);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('server-timing')).toMatch(/^api;dur=\d+$/);
        expect(response.headers.get('set-cookie')).toBeNull();
        expect(response.headers.get('retry-after')).toBe('3');
        expect(response.headers.get('x-ratelimit-scope')).toBe('site');
        expect(response.headers.get('x-ratelimit-reset')).toBe('123');
        expect(await response.text()).toBe('{"items":[]}');
    });

    it.each([
        ['wrong method', 'GET', PATH, '', 405],
        ['missing pass', 'POST', PATH, '', 401],
        ['personal token', 'POST', PATH, 'personal-api-token', 401],
        ['signed API token', 'POST', PATH, 'eyJhbGciOiJIUzI1NiJ9.e30.c2ln', 401],
        ['invalid organization ID', 'POST', PATH.replace('org_1', 'org%20bad'), SEARCH_PASS, 400],
        ['invalid site ID', 'POST', PATH.replace('site-1', 'site.bad'), SEARCH_PASS, 400],
    ] as const)('rejects %s', async (_name, method, path, pass, status) => {
        const headers = new Headers({ 'x-forwarded-host': 'docs.example.com' });
        if (pass) {
            headers.set(PASS_HEADER, pass);
        }
        const response = await middleware(
            new NextRequest(`https://origin.example.com${path}`, { method, headers })
        );

        expect(response.status).toBe(status);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('returns an uncached 502 when the upstream request fails', async () => {
        fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        const response = await middleware(
            new NextRequest(`https://origin.example.com${PATH}`, {
                method: 'POST',
                headers: { 'x-forwarded-host': 'docs.example.com', [PASS_HEADER]: SEARCH_PASS },
            })
        );

        expect(response.status).toBe(502);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('server-timing')).toMatch(/^api;dur=\d+$/);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('returns an uncached 502 when reading the upstream response body fails', async () => {
        const body = new ReadableStream({
            start(controller) {
                controller.error(new TypeError('Connection reset'));
            },
        });
        fetchSpy.mockResolvedValueOnce(new Response(body, { status: 200 }));
        const response = await middleware(
            new NextRequest(`https://origin.example.com${PATH}`, {
                method: 'POST',
                headers: { 'x-forwarded-host': 'docs.example.com', [PASS_HEADER]: SEARCH_PASS },
            })
        );

        expect(response.status).toBe(502);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('server-timing')).toMatch(/^api;dur=\d+$/);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('passes through null-body statuses without throwing', async () => {
        fetchSpy.mockResolvedValueOnce(new Response(null, { status: 204 }));
        const response = await middleware(
            new NextRequest(`https://origin.example.com${PATH}`, {
                method: 'POST',
                headers: { 'x-forwarded-host': 'docs.example.com', [PASS_HEADER]: SEARCH_PASS },
            })
        );

        expect(response.status).toBe(204);
        expect(response.body).toBeNull();
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('server-timing')).toMatch(/^api;dur=\d+$/);
    });
});

describe('Updates page middleware', () => {
    it.each([
        ['/changelog', '', '/changelog', null],
        ['/changelog', '?page=2', '/changelog/2', null],
        ['/changelog', '?page=500&tag=fixes&tag=releases', '/changelog/500', 'noindex, follow'],
        ['/changelog', '?tag=fixes', '/changelog', 'noindex, follow'],
        ['/changelog', '?page=1', '/changelog', null],
        ['/changelog', '?page=0', '/changelog', null],
        ['/changelog', '?page=-1', '/changelog', null],
        ['/changelog', '?page=abc', '/changelog', null],
        ['/changelog', '?page=501', '/changelog', null],
        ['/changelog.md', '?page=2', '/~gitbook/markdown/changelog', null],
        ['/changelog/rss.xml', '?page=2', '/~gitbook/rss/changelog', null],
        ['/llms-full.txt', '?page=2', '/llms-full.txt', null],
        ['/sitemap.xml', '?page=2', '/sitemap.xml', null],
        ['/changelog', '?page=2&tag=fixes&ask=test', '/changelog/2', 'none'],
        ['/~gitbook/embed/page/changelog', '?page=2', '/~gitbook/embed/page/%2Fchangelog/2', null],
    ] as const)(
        'rewrites %s%s without changing its query',
        async (path, search, suffix, robots) => {
            const url = new URL(`https://docs.example.com${path}${search}`);
            fetchSpy.mockResolvedValueOnce(
                Response.json({
                    site: 'site',
                    siteSpace: 'variant',
                    space: 'space',
                    organization: 'org',
                    apiToken: 'content-token',
                    pathname: path,
                    basePath: '',
                    siteBasePath: '',
                    canonicalUrl: url.origin + url.pathname,
                    complete: true,
                })
            );

            const request = new NextRequest(url, { headers: { 'x-forwarded-host': url.host } });
            const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
                RequestCookiesAdapter.seal(request.cookies)
            );
            let response;
            try {
                response = await middleware(request);
            } finally {
                cookiesSpy.mockRestore();
            }

            expect(response.headers.get('x-gitbook-route-type')).toBe('static');
            expect(response.headers.get('x-robots-tag')).toBe(robots);
            const rewrite = response.headers.get('x-middleware-rewrite');
            expect(rewrite).not.toBeNull();
            const destination = new URL(rewrite!);
            expect(destination.pathname).toEndWith(suffix);
            expect(destination.search).toBe(search);
        }
    );
});

describe('Site preview sign-in', () => {
    it('preserves the requested page through sign-in and forwards the selected site revision', async () => {
        const requested = new URL(
            'site_foo/api/getting%20started?view=compact&next=%2Fguide%3Ftab%3Dfirst',
            env.GITBOOK_PREVIEW_BASE_URL
        );
        const cookieName = getPathScopedCookieName('gitbook-api-token', 'preview/site_foo');
        const request = new NextRequest(requested, {
            headers: { 'x-forwarded-host': requested.host },
        });
        request.cookies.set(cookieName, 'existing-preview-token');

        const authURL = new URL('https://app.gitbook.com/o/org_foo/sites/site_foo/preview/auth');
        authURL.searchParams.set('redirect', requested.origin + requested.pathname);
        fetchSpy.mockResolvedValueOnce(
            Response.json({ target: 'application', redirect: authURL.toString() })
        );

        const redirect = await middleware(request);

        expect(redirect.status).toBe(307);
        expect(new URL(redirect.headers.get('location')!).searchParams.get('redirect')).toBe(
            requested.toString()
        );
        expect(new Headers(fetchSpy.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(
            'Bearer existing-preview-token'
        );

        const pinnedURL = new URL(
            'site_foo/~/revisions/rev_preview/api/getting%20started',
            env.GITBOOK_PREVIEW_BASE_URL
        );
        pinnedURL.search = requested.search;
        const pinnedRequest = new NextRequest(pinnedURL, {
            headers: { 'x-forwarded-host': pinnedURL.host },
        });
        pinnedRequest.cookies.set(cookieName, 'fresh-preview-token');

        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_foo',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org_foo',
                apiToken: 'content-token',
                siteRevision: 'rev_preview',
                pathname: '/getting%20started',
                basePath: new URL('./', pinnedURL).pathname,
                siteBasePath: new URL(
                    'site_foo/~/revisions/rev_preview/',
                    env.GITBOOK_PREVIEW_BASE_URL
                ).pathname,
                canonicalUrl: pinnedURL.origin + pinnedURL.pathname,
                preview: true,
                complete: true,
            })
        );
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(pinnedRequest.cookies)
        );
        let response;
        try {
            response = await middleware(pinnedRequest);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(new Headers(fetchSpy.mock.calls[1]?.[1]?.headers).get('authorization')).toBe(
            'Bearer fresh-preview-token'
        );
        const rewrite = new URL(response.headers.get('x-middleware-rewrite')!);
        const segments = rewrite.pathname.split('/');
        const params = {
            mode: segments[3]!,
            siteURL: segments[4]!,
            siteData: segments[5]!,
            pagePath: decodeURIComponent(segments[6]!),
        };
        expect(getPagePathFromParams(params)).toBe('getting started');
        expect(rewrite.searchParams.get('view')).toBe('compact');
        expect(rewrite.searchParams.get('next')).toBe('/guide?tab=first');
        expect(getSiteURLDataFromParams(params)).toMatchObject({
            siteRevision: 'rev_preview',
            preview: true,
        });
    });
});

describe('Site change request previews', () => {
    it.each([
        ['published', new URL('https://docs.example.com/'), 'getting%20started', 42],
        [
            'authenticated',
            new URL('site_foo/', env.GITBOOK_PREVIEW_BASE_URL),
            'getting%20started',
            42,
        ],
        ['markdown', new URL('https://docs.example.com/'), 'getting%20started.md', 42],
        ['public ID', new URL('https://docs.example.com/'), 'getting%20started', 'cr_example'],
    ])(
        'resolves the latest revision during rendering for %s content',
        async (kind, baseURL, pagePath, selector) => {
            const previewPath = `~/change-requests/${selector}/`;
            const requested = new URL(previewPath + 'api/' + pagePath + '?view=compact', baseURL);
            const siteBasePath = new URL(previewPath, baseURL).pathname;
            const basePath = new URL('./', requested).pathname;
            const request = new NextRequest(requested, {
                headers: { 'x-forwarded-host': requested.host },
            });
            if (kind === 'authenticated') {
                const cookieName = getPathScopedCookieName('gitbook-api-token', 'preview/site_foo');
                request.cookies.set(cookieName, 'preview-session');
            }
            const cookies = spyOn(nextHeaders, 'cookies').mockResolvedValue(
                RequestCookiesAdapter.seal(request.cookies)
            );

            const cacheTag = spyOn(nextCache, 'cacheTag').mockImplementation(() => {});
            const cacheLife = spyOn(nextCache, 'cacheLife').mockImplementation(() => {});

            try {
                for (const siteRevision of ['rev_first', 'rev_second']) {
                    const initialCalls = fetchSpy.mock.calls.length;
                    fetchSpy.mockResolvedValueOnce(
                        Response.json({
                            site: 'site_foo',
                            siteSpace: 'variant',
                            space: 'space',
                            organization: 'org_foo',
                            apiToken: 'scoped-content-token',
                            siteChangeRequest: selector,
                            pathname: '/' + pagePath,
                            basePath,
                            siteBasePath,
                            canonicalUrl: requested.origin + requested.pathname,
                            preview: kind === 'authenticated',
                            complete: true,
                        })
                    );

                    const response = await middleware(request);

                    expect(fetchSpy).toHaveBeenCalledTimes(initialCalls + 1);
                    expect(response.headers.get('location')).toBeNull();
                    expect(response.headers.get('cache-control')).toBeNull();
                    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
                    const rewrite = new URL(response.headers.get('x-middleware-rewrite')!);
                    const segments = rewrite.pathname.split('/');
                    expect(segments[2]).toBe('static');
                    if (kind === 'markdown') {
                        expect(segments.slice(6, 8)).toEqual(['~gitbook', 'markdown']);
                    }
                    const params = {
                        mode: segments[3]!,
                        siteURL: segments[4]!,
                        siteData: segments[5]!,
                        pagePath: decodeURIComponent(segments.at(-1)!),
                    };
                    expect(getPagePathFromParams(params)).toBe('getting started');
                    expect(rewrite.searchParams.get('view')).toBe('compact');
                    const siteURLData = getSiteURLDataFromParams(params);
                    expect(siteURLData).toMatchObject({
                        siteChangeRequest: selector,
                        siteBasePath,
                        basePath,
                    });
                    expect(siteURLData.siteRevision).toBeUndefined();

                    const baseContext = getBaseContext({
                        siteURL: requested,
                        siteURLData,
                        urlMode: 'url-host',
                    });
                    expect(fetchSpy).toHaveBeenCalledTimes(initialCalls + 1);

                    const space = {
                        id: 'space',
                        organization: 'org_foo',
                        revision: 'live_revision',
                    };
                    const sourceRevision = `space_${siteRevision}`;
                    fetchSpy.mockImplementation(async (input, init) => {
                        const path = new URL(String(input)).pathname;
                        if (path.endsWith(`/sites/site_foo/change-requests/${selector}`)) {
                            expect(new Headers(init?.headers).get('authorization')).toBe(
                                'Bearer scoped-content-token'
                            );
                            expect(init?.next?.revalidate).toBe(0);
                            return Response.json({ id: 'cr_example', number: 42, siteRevision });
                        }
                        if (path.endsWith('/sites/site_foo/published')) {
                            return Response.json({
                                site: { urls: {} },
                                structure: {
                                    type: 'siteSpaces',
                                    structure: [{ id: 'variant', space }],
                                },
                                customizations: { site: {}, siteSpaces: {} },
                                scripts: [],
                            });
                        }
                        if (path.endsWith('/spaces/space')) {
                            return Response.json(space);
                        }
                        if (
                            path.endsWith(`/sites/site_foo/revisions/${siteRevision}/content/space`)
                        ) {
                            return Response.json({
                                id: `computed_${sourceRevision}`,
                                type: 'computed',
                                sourceRevision,
                                pages: [],
                            });
                        }
                        throw new Error(`Unexpected preview API request to ${path}`);
                    });

                    const context = await fetchSiteContextByURLLookup(baseContext, siteURLData);

                    expect(context.siteChangeRequest).toMatchObject({ number: 42, siteRevision });
                    expect(cacheTag).toHaveBeenCalledWith(
                        'site-change-request:site_foo:cr_example'
                    );
                    expect(cacheLife).toHaveBeenCalledWith('minutes');
                    expect(context.siteRevision).toBeUndefined();
                    expect(context.revisionId).toBe(sourceRevision);
                    expect(fetchSpy).toHaveBeenCalledTimes(initialCalls + 5);
                }
            } finally {
                cookies.mockRestore();
                cacheTag.mockRestore();
                cacheLife.mockRestore();
            }
        }
    );
});

describe('Site OAuth consent middleware', () => {
    it('should forward a request URL that finds the visitor cookie on a proxied site', async () => {
        const consentPath = '/~gitbook/oauth2/v1/site_1/authorize';
        const proxyURL = new URL(`https://proxy.gitbook.site/sites/site_1${consentPath}`);
        const siteBasePath = '/dna/docs/';
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_1',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: consentPath.slice(1),
                basePath: siteBasePath,
                siteBasePath,
                canonicalUrl: `https://docs.example.com/dna/docs${consentPath}`,
                complete: true,
            })
        );

        // The cookie is scoped the way the middleware stores the token from a proxied login callback.
        const cookieBasePath = getVisitorAuthBasePath(proxyURL, { siteBasePath });
        const cookieName = getVisitorAuthCookieName(cookieBasePath);
        const cookieValue = getVisitorAuthCookieValue(cookieBasePath, 'visitor-jwt');
        const request = new NextRequest(`https://origin.example.com/ignored?gb_oauth_state=abc`, {
            headers: {
                ...signedGitBookURLHeaders(`${proxyURL}?gb_oauth_state=abc`),
                cookie: `${cookieName}=${encodeURIComponent(cookieValue)}`,
            },
        });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(response.headers.get('x-middleware-rewrite')).not.toBeNull();
        const forwardedURL = response.headers.get(
            `x-middleware-request-${MiddlewareHeaders.SiteRequestURL}`
        );
        expect(forwardedURL).toBe(proxyURL.toString());
        expect(
            getVisitorToken({
                cookies: request.cookies.getAll(),
                headers: new Headers(),
                url: new URL(forwardedURL!),
            })
        ).toMatchObject({ source: 'visitor-auth-cookie', token: 'visitor-jwt' });
    });
});

describe('Visitor logout middleware', () => {
    it('never caches the logout response, even on adaptive content', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_1',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: '~gitbook/auth/logout',
                basePath: '/',
                siteBasePath: '/',
                canonicalUrl: 'https://docs.example.com/~gitbook/auth/logout',
                contextId: 'context-1',
                complete: true,
            })
        );
        const url = 'https://docs.example.com/~gitbook/auth/logout';
        const request = new NextRequest(url, { headers: signedGitBookURLHeaders(url) });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(response.headers.get('x-middleware-rewrite')).not.toBeNull();
        expect(response.headers.get('cache-control')).toBe('no-store');
    });
});

describe('Trailing-slash normalization middleware', () => {
    it.each(['GET', 'HEAD'])(
        'returns 308 with bounded cache-control for %s without calling the API',
        async (method) => {
            const request = new NextRequest('https://origin.example.com/ignored', {
                method,
                headers: {
                    ...signedGitBookURLHeaders('https://docs.example.com/old-page/'),
                },
            });
            const response = await middleware(request);

            expect(fetchSpy).not.toHaveBeenCalled();
            expect(response.status).toBe(308);
            expect(response.headers.get('location')).toBe('https://docs.example.com/old-page');
            expect(response.headers.get('cache-control')).toBe('private, max-age=86400');
        }
    );

    it('keeps 302 for POST trailing-slash requests', async () => {
        const request = new NextRequest('https://origin.example.com/ignored', {
            method: 'POST',
            headers: {
                ...signedGitBookURLHeaders('https://docs.example.com/old-page/'),
            },
        });
        const response = await middleware(request);

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(response.status).toBe(302);
        expect(response.headers.get('location')).toBe('https://docs.example.com/old-page');
        expect(response.headers.get('cache-control')).toBeNull();
    });

    it('preserves cache-control and adds x-robots-tag on trailing-slash revision URLs', async () => {
        const request = new NextRequest('https://origin.example.com/ignored', {
            method: 'GET',
            headers: {
                ...signedGitBookURLHeaders('https://docs.example.com/~/revisions/rev_1/old-page/'),
            },
        });
        const response = await middleware(request);

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(response.status).toBe(308);
        expect(response.headers.get('location')).toBe(
            'https://docs.example.com/~/revisions/rev_1/old-page'
        );
        expect(response.headers.get('cache-control')).toBe('private, max-age=86400');
        expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    });
});

describe('URL normalization on the main host', () => {
    const ORIGIN = 'https://app.example.com';
    let hostSpy: ReturnType<typeof spyOn>;

    beforeEach(() => {
        hostSpy = spyOn(env, 'isGitBookHostURL').mockReturnValue(true);
    });
    afterEach(() => hostSpy.mockRestore());

    it.each([
        ['GET', 308, 'private, max-age=86400'],
        ['HEAD', 308, 'private, max-age=86400'],
        ['POST', 302, null],
    ])('redirects a trailing slash on the current origin for %s', async (method, status, cache) => {
        const response = await middleware(
            new NextRequest(`${ORIGIN}/url/docs.example.com/page/`, { method })
        );

        expect(response.headers.get('location')).toBe(`${ORIGIN}/url/docs.example.com/page`);
        expect(response.status).toBe(status);
        expect(response.headers.get('cache-control')).toBe(cache);
    });

    it('keeps content redirects on the current origin', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({ target: 'content', redirect: 'https://docs.example.com/new' })
        );
        const response = await middleware(
            new NextRequest(`${ORIGIN}/url/docs.example.com/old?a=1`)
        );

        expect(response.headers.get('location')).toBe(`${ORIGIN}/url/docs.example.com/new?a=1`);
    });

    it.each([
        ['double encoding', 'docs.example.com/p%2561ge', 'docs.example.com/page'],
        ['encoded slash', 'docs.example.com/page%2f', 'docs.example.com/page'],
        ['encoded backslashes', 'docs.example.com/%5c%5ca/b', 'docs.example.com/a/b'],
        ['duplicate slashes', 'docs.example.com//a//b', 'docs.example.com/a/b'],
        ['query', 'docs.example.com/p%61ge?a=1&b=%2F', 'docs.example.com/page?a=1&b=%2F'],
        ['userinfo', 'user:pass@docs.example.com/p%61ge', 'docs.example.com/page'],
        ['port', 'docs.example.com:8443/p%61ge', 'docs.example.com:8443/page'],
        ['mixed-case host', 'DOCS.Example.com/P%61ge', 'docs.example.com/Page'],
        ['IDN host', 'b%C3%BCcher.example/p%61ge', 'xn--bcher-kva.example/page'],
        [
            'revision',
            'docs.example.com/~/revisions/rev_1/p%61ge',
            'docs.example.com/~/revisions/rev_1/page',
        ],
    ])('stays on the current origin: %s', async (_name, input, expected) => {
        const response = await middleware(new NextRequest(`${ORIGIN}/url/${input}`));

        expect(response.headers.get('location')).toBe(`${ORIGIN}/url/${expected}`);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('responds 404 after the redirect when the host is not a site', async () => {
        fetchSpy.mockImplementation(async () =>
            Response.json({ error: { code: 404, message: 'Not found' } }, { status: 404 })
        );
        const redirect = await middleware(new NextRequest(`${ORIGIN}/url/unknown.example/p%61ge`));
        const response = await middleware(new NextRequest(redirect.headers.get('location') ?? ''));

        expect(response.status).toBe(404);
        expect(response.headers.get('location')).toBeNull();
    });
});

describe('Prototype safety in middleware', () => {
    it('does not crash when a page pathname matches an Object.prototype key', async () => {
        const url = new URL('https://docs.example.com/toString');
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'toString',
                basePath: '',
                siteBasePath: '',
                canonicalUrl: url.toString(),
                complete: true,
            })
        );

        const request = new NextRequest(url, { headers: { 'x-forwarded-host': url.host } });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        const rewrite = response.headers.get('x-middleware-rewrite');
        expect(rewrite).not.toBeNull();
        expect(new URL(rewrite!).pathname).toEndWith('/toString');
    });
});

describe('Middleware header sanitization', () => {
    it('strips incoming internal middleware headers on public dynamic site routes', async () => {
        const url = new URL('https://docs.example.com/~gitbook/pdf');
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: '~gitbook/pdf',
                basePath: '',
                siteBasePath: '',
                canonicalUrl: url.toString(),
                complete: true,
            })
        );

        const request = new NextRequest(url, {
            headers: {
                'x-forwarded-host': url.host,
                'user-agent': 'test-client',
                [MiddlewareHeaders.Customization]: 'styling:(theme:clean)',
                [MiddlewareHeaders.Theme]: 'dark',
                [MiddlewareHeaders.APIToken]: 'ignored-token',
                [MiddlewareHeaders.SiteURLData]: '{"site":"ignored"}',
                cookie: `${MiddlewareHeaders.Customization}=variant:%25ZZ`,
            },
        });
        expect(request.cookies.get(MiddlewareHeaders.Customization)?.value).toBe('variant:%ZZ');
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(response.headers.get('x-middleware-rewrite')).not.toBeNull();
        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.Customization}`)
        ).toBeNull();
        expect(response.headers.get(`x-middleware-request-${MiddlewareHeaders.Theme}`)).toBeNull();
        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.APIToken}`)
        ).toBeNull();
        expect(response.headers.get('x-middleware-request-user-agent')).toBe('test-client');
        expect(
            JSON.parse(
                response.headers.get(`x-middleware-request-${MiddlewareHeaders.SiteURLData}`)!
            )
        ).toMatchObject({ site: 'site', apiToken: 'content-token' });
    });

    it('still forwards customization and theme overrides on preview requests', async () => {
        const customization = 'styling:(theme:clean)';
        const url = new URL(
            `https://docs.example.com/page?customization=${encodeURIComponent(customization)}&theme=dark`
        );
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'page',
                basePath: '',
                siteBasePath: '',
                canonicalUrl: 'https://docs.example.com/page',
                preview: true,
                complete: true,
            })
        );

        const request = new NextRequest(url, {
            headers: {
                'x-forwarded-host': url.host,
                [MiddlewareHeaders.Customization]: 'client:(a:1)',
                [MiddlewareHeaders.Theme]: 'light',
                [MiddlewareHeaders.APIToken]: 'ignored-token',
            },
        });
        const mutableCookies = MutableRequestCookiesAdapter.wrap(request.cookies);
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue({
            get: mutableCookies.get.bind(mutableCookies),
            getAll: mutableCookies.getAll.bind(mutableCookies),
            has: mutableCookies.has.bind(mutableCookies),
            set: mutableCookies.set.bind(mutableCookies),
            delete: mutableCookies.delete.bind(mutableCookies),
            size: request.cookies.size,
            [Symbol.iterator]: () => request.cookies[Symbol.iterator](),
            toString: mutableCookies.toString.bind(mutableCookies),
        });
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.Customization}`)
        ).toBe(encodeURIComponent(customization));
        expect(response.headers.get(`x-middleware-request-${MiddlewareHeaders.Theme}`)).toBe(
            'dark'
        );
        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.APIToken}`)
        ).toBeNull();
    });

    it('strips incoming middleware headers and forwards API token only on request headers for space PDF routes', async () => {
        const cookieName = getPathScopedCookieName('gitbook-api-token', '~space/space_1');
        const request = new NextRequest('https://origin.example.com/~space/space_1/~gitbook/pdf', {
            headers: {
                host: 'origin.example.com',
                cookie: `${cookieName}=real-space-token`,
                [MiddlewareHeaders.Customization]: 'styling:(theme:clean)',
                [MiddlewareHeaders.Theme]: 'dark',
                [MiddlewareHeaders.APIToken]: 'ignored-token',
                [MiddlewareHeaders.SiteURLData]: '{"site":"ignored"}',
            },
        });

        const response = await middleware(request);

        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.get(MiddlewareHeaders.APIToken)).toBeNull();
        expect(response.headers.get(`x-middleware-request-${MiddlewareHeaders.APIToken}`)).toBe(
            'real-space-token'
        );
        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.Customization}`)
        ).toBeNull();
        expect(response.headers.get(`x-middleware-request-${MiddlewareHeaders.Theme}`)).toBeNull();
        expect(
            response.headers.get(`x-middleware-request-${MiddlewareHeaders.SiteURLData}`)
        ).toBeNull();
    });

    it('strips incoming middleware headers on fallback main-host routes', async () => {
        const request = new NextRequest('https://origin.example.com/~gitbook/env', {
            headers: {
                host: 'origin.example.com',
                'user-agent': 'test-client',
                [MiddlewareHeaders.Customization]: 'styling:(theme:clean)',
                [MiddlewareHeaders.Theme]: 'dark',
                [MiddlewareHeaders.APIToken]: 'ignored-token',
                [MiddlewareHeaders.SiteURLData]: '{"site":"ignored"}',
            },
        });

        const response = await middleware(request);

        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.get('x-middleware-request-user-agent')).toBe('test-client');
        for (const header of Object.values(MiddlewareHeaders)) {
            expect(response.headers.get(`x-middleware-request-${header}`)).toBeNull();
        }
    });

    it('keeps ask visitor headers from breaking out of the Rison siteData route param', async () => {
        const url = new URL('https://docs.example.com/page.md?ask=hello');
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_1',
                siteSpace: 'variant_1',
                space: 'space_1',
                organization: 'org_1',
                apiToken: 'content-token',
                pathname: 'page.md',
                basePath: '',
                siteBasePath: '',
                canonicalUrl: 'https://docs.example.com/page.md',
                complete: true,
            })
        );

        const request = new NextRequest(url, {
            headers: {
                'x-forwarded-host': url.host,
                'user-agent': 'x%27),apiToken:%27forged',
                'signature-agent': "x%27),preview:!t,%2527',)%25 café",
            },
        });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        const rewrite = response.headers.get('x-middleware-rewrite');
        expect(rewrite).not.toBeNull();
        const segments = new URL(rewrite!).pathname.split('/');
        const rawSiteData = segments[5];
        expect(rawSiteData).toBeDefined();

        // Next.js may URL-decode dynamic route params before getSiteURLDataFromParams decodes again.
        for (const siteDataParam of [rawSiteData!, decodeURIComponent(rawSiteData!)]) {
            const decoded = getSiteURLDataFromParams({
                mode: segments[3]!,
                siteURL: segments[4]!,
                siteData: siteDataParam,
            });
            expect(decoded.apiToken).toBe('content-token');
            expect(decoded.organization).toBe('org_1');
            expect(decoded.site).toBe('site_1');
            expect(decoded.preview).toBeUndefined();
            expect(decoded.askVisitorAgent).toEqual({
                userAgent: 'x27),apiToken:27forged',
                signatureAgent: "x27),preview:!t,2527',)25 café",
            });
        }
    });
});

describe('x-gitbook-url signature', () => {
    const URL_VALUE = 'https://docs.example.com/old-page/?q=1';

    async function requestWithSignature(signature: string | null) {
        const headers = new Headers({ 'x-gitbook-url': URL_VALUE });
        if (signature !== null) {
            headers.set('x-gitbook-url-signature', signature);
        }
        return middleware(new NextRequest('https://origin.example.com/ignored', { headers }));
    }

    function expectHonored(response: Response) {
        expect(response.status).toBe(308);
        expect(response.headers.get('location')).toBe('https://docs.example.com/old-page?q=1');
    }

    function expectRejected(response: Response) {
        expect(response.status).toBe(403);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('location')).toBeNull();
        expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    }

    it('honors the header with a valid signature', async () => {
        const statusSpy = spyOn(gitbookURLSignature, 'getGitBookURLSignatureStatus');
        const signature = signGitBookURL(URL_VALUE);
        let response;
        try {
            response = await requestWithSignature(signature);
            expect(statusSpy).toHaveBeenCalledTimes(1);
            expect(statusSpy.mock.calls[0]?.[0]).toEqual({
                url: URL_VALUE,
                signature,
                secret: SIGNING_SECRET,
            });
            expect(await statusSpy.mock.results[0]?.value).toBe('valid');
        } finally {
            statusSpy.mockRestore();
        }

        expectHonored(response);
    });

    it.each([
        ['a missing signature', null, 'missing'],
        ['a wrong signature', signGitBookURL('https://other.example.com/'), 'invalid'],
        ['a malformed signature', 'internal', 'invalid'],
    ] as const)('rejects the header with %s', async (_name, signature, status) => {
        const statusSpy = spyOn(gitbookURLSignature, 'getGitBookURLSignatureStatus');
        let response;
        try {
            response = await requestWithSignature(signature);
            expect(await statusSpy.mock.results[0]?.value).toBe(status);
        } finally {
            statusSpy.mockRestore();
        }

        expectRejected(response);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('rejects the header when no secret is configured outside development', async () => {
        secretSpy.mockReturnValue(null);
        const devSpy = spyOn(gitbookURLSignature, 'isUnsignedGitBookURLAllowed').mockReturnValue(
            false
        );
        try {
            expectRejected(await requestWithSignature(null));
        } finally {
            devSpy.mockRestore();
        }
    });

    it('honors the header when no secret is configured in development', async () => {
        secretSpy.mockReturnValue(null);
        const devSpy = spyOn(gitbookURLSignature, 'isUnsignedGitBookURLAllowed').mockReturnValue(
            true
        );
        try {
            expectHonored(await requestWithSignature(null));
        } finally {
            devSpy.mockRestore();
        }
    });

    it('rejects the header when the signature check throws', async () => {
        const statusSpy = spyOn(
            gitbookURLSignature,
            'getGitBookURLSignatureStatus'
        ).mockRejectedValue(new Error('crypto unavailable'));
        try {
            expectRejected(await requestWithSignature(signGitBookURL(URL_VALUE)));
        } finally {
            statusSpy.mockRestore();
        }
    });

    it('does not check requests without the header', async () => {
        const statusSpy = spyOn(gitbookURLSignature, 'getGitBookURLSignatureStatus');
        try {
            await middleware(
                new NextRequest('https://docs.example.com/old-page/', {
                    headers: { 'x-forwarded-host': 'docs.example.com' },
                })
            );
            expect(statusSpy).not.toHaveBeenCalled();
        } finally {
            statusSpy.mockRestore();
        }
    });

    it('does not forward the headers to site routes', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_1',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'page',
                basePath: '/docs/',
                siteBasePath: '/docs/',
                canonicalUrl: 'https://docs.example.com/docs/page',
                complete: true,
            })
        );
        const request = new NextRequest('https://origin.example.com/ignored', {
            headers: {
                ...signedGitBookURLHeaders('https://docs.example.com/docs/page'),
                'user-agent': 'test-client',
            },
        });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(response.headers.get('x-middleware-rewrite')).not.toBeNull();
        expect(response.headers.get('x-middleware-request-user-agent')).toBe('test-client');
        expect(response.headers.get('x-middleware-request-x-gitbook-url')).toBeNull();
        expect(response.headers.get('x-middleware-request-x-gitbook-url-signature')).toBeNull();
    });

    it('does not forward a stray signature to other routes', async () => {
        const response = await middleware(
            new NextRequest('https://origin.example.com/~gitbook/env', {
                headers: {
                    host: 'origin.example.com',
                    'user-agent': 'test-client',
                    'x-gitbook-url-signature': signGitBookURL('https://docs.example.com/'),
                },
            })
        );

        expect(response.headers.get('x-middleware-next')).toBe('1');
        expect(response.headers.get('x-middleware-request-user-agent')).toBe('test-client');
        expect(response.headers.get('x-middleware-request-x-gitbook-url-signature')).toBeNull();
    });
});

describe('Server action origin', () => {
    const ACTION_ID = 'a'.repeat(42);

    async function getForwardedHeaders(
        url: string,
        headers: Record<string, string>,
        options: { body?: BodyInit; withNextAction?: boolean } = {}
    ) {
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site_1',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'page',
                basePath: '/docs/',
                siteBasePath: '/docs/',
                canonicalUrl: 'https://docs.example.com/docs/page',
                complete: true,
            })
        );
        const defaultHeaders: Record<string, string> = {};
        if (options.withNextAction !== false) {
            defaultHeaders['content-type'] = 'text/plain;charset=UTF-8';
            defaultHeaders['next-action'] = ACTION_ID;
        }
        const request = new NextRequest(url, {
            method: 'POST',
            body: options.body ?? '[]',
            headers: {
                ...defaultHeaders,
                ...headers,
            },
        });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        expect(response.headers.get('x-middleware-rewrite')).not.toBeNull();
        return {
            origin: response.headers.get('x-middleware-request-origin'),
            forwardedHost: response.headers.get('x-middleware-request-x-forwarded-host'),
        };
    }

    it.each([
        ['the public site origin', 'https://docs.example.com', 'https://origin.example.com'],
        ['the proxy origin', 'https://proxy.gitbook.site', 'https://origin.example.com'],
        ['a cross-site origin', 'https://attacker.example', 'null'],
        ['the instance origin', 'https://origin.example.com', 'null'],
        ['a different scheme', 'http://docs.example.com', 'null'],
        ['an opaque origin', 'null', 'null'],
        ['a malformed origin', 'not an origin', 'null'],
    ])('forwards %s on a proxied site', async (_name, origin, expected) => {
        const forwarded = await getForwardedHeaders('https://origin.example.com/ignored', {
            ...signedGitBookURLHeaders('https://proxy.gitbook.site/sites/site_1/page'),
            origin,
        });

        expect(forwarded).toEqual({ origin: expected, forwardedHost: 'origin.example.com' });
    });

    it.each([
        ['the site origin', 'https://docs.example.com', 'https://docs.example.com'],
        ['a cross-site origin', 'https://attacker.example', 'null'],
    ])('forwards %s on a forwarded host', async (_name, origin, expected) => {
        const forwarded = await getForwardedHeaders('https://docs.example.com/docs/page', {
            'x-forwarded-host': 'docs.example.com',
            origin,
        });

        expect(forwarded).toEqual({ origin: expected, forwardedHost: 'docs.example.com' });
    });

    it.each([
        [
            'the local host origin',
            'localhost:3000',
            'http://localhost:3000',
            'http://localhost:3000',
        ],
        [
            'a LAN host origin',
            '192.168.1.50:3000',
            'http://192.168.1.50:3000',
            'http://localhost:3000',
        ],
        ['a cross-site origin', '192.168.1.50:3000', 'https://attacker.example', 'null'],
    ])('forwards %s in /url/ mode', async (_name, host, origin, expected) => {
        const hostSpy = spyOn(env, 'isGitBookHostURL').mockReturnValue(true);
        try {
            const forwarded = await getForwardedHeaders(
                'http://localhost:3000/url/docs.example.com/docs/page',
                { host, origin }
            );

            expect(forwarded).toEqual({ origin: expected, forwardedHost: 'localhost:3000' });
        } finally {
            hostSpy.mockRestore();
        }
    });

    it('forwards null for a cross-site multipart form POST without a next-action header', async () => {
        const formData = new FormData();
        formData.set('1_field', 'value');
        const forwarded = await getForwardedHeaders(
            'https://docs.example.com/docs/page',
            {
                'x-forwarded-host': 'docs.example.com',
                origin: 'https://attacker.example',
            },
            { body: formData, withNextAction: false }
        );

        expect(forwarded).toEqual({ origin: 'null', forwardedHost: 'docs.example.com' });
    });

    it('does not add an origin the browser did not send', async () => {
        const forwarded = await getForwardedHeaders('https://docs.example.com/docs/page', {
            'x-forwarded-host': 'docs.example.com',
        });

        expect(forwarded).toEqual({ origin: null, forwardedHost: 'docs.example.com' });
    });
});

describe('Internal site routes', () => {
    const SITE_DATA = encodeURIComponent(
        `(apiToken:'t',siteBasePath:'x"></script><script>alert(1)//')`
    );
    const INTERNAL_PATHS = [
        `/sites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/sites/dynamic/url/docs.example.com/${SITE_DATA}/page`,
        `//sites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/%73ites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/%2573ites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/SITES/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/./sites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        `/x/../sites/static/url/docs.example.com/${SITE_DATA}/~gitbook/embed/demo`,
        '/sites',
        '/%73ites/static/url/a/%E0%A4%A/x',
        '/%73ites/static/a%',
        '/%2573ites/a%',
        '//~space/space_1/~gitbook/pdf',
        '/%7Espace/space_1/~gitbook/pdf',
        '/~SITE/site_1/~gitbook/pdf',
    ];

    describe.each([
        ['main', 'isGitBookHostURL', 'https://app.example.com'],
        ['assets', 'isGitBookAssetsHostURL', 'https://assets.example.com'],
    ] as const)('on the %s host', (_name, hostCheck, origin) => {
        let hostSpy: ReturnType<typeof spyOn>;
        beforeEach(() => {
            hostSpy = spyOn(env, hostCheck).mockReturnValue(true);
        });
        afterEach(() => hostSpy.mockRestore());

        it.each(INTERNAL_PATHS)('refuses %s', async (path) => {
            const response = await middleware(new NextRequest(`${origin}${path}`));

            expect(response.status).toBe(404);
            expect(response.headers.get('x-middleware-next')).toBeNull();
            expect(response.headers.get('x-middleware-rewrite')).toBeNull();
            expect(fetchSpy).not.toHaveBeenCalled();
        });

        it.each(['/~gitbook/env', '/_next/data/build/page.json', '/favicon.ico', '/sitesmap'])(
            'still passes %s through',
            async (path) => {
                const response = await middleware(new NextRequest(`${origin}${path}`));

                expect(response.headers.get('x-middleware-next')).toBe('1');
            }
        );
    });

    it('still serves /url/ requests on the main host', async () => {
        const hostSpy = spyOn(env, 'isGitBookHostURL').mockReturnValue(true);
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'page',
                basePath: '/docs/',
                siteBasePath: '/docs/',
                canonicalUrl: 'https://docs.example.com/docs/page',
                complete: true,
            })
        );
        const request = new NextRequest('https://app.example.com/url/docs.example.com/docs/page');
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
            hostSpy.mockRestore();
        }

        const rewrite = response.headers.get('x-middleware-rewrite');
        expect(rewrite).not.toBeNull();
        expect(new URL(rewrite!).pathname).toStartWith('/sites/static/url/');
    });

    it('treats a custom-domain path starting with sites/ as a page path', async () => {
        const url = new URL('https://docs.example.com/sites/static/page');
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                site: 'site',
                siteSpace: 'variant',
                space: 'space',
                organization: 'org',
                apiToken: 'content-token',
                pathname: 'sites/static/page',
                basePath: '',
                siteBasePath: '',
                canonicalUrl: url.toString(),
                complete: true,
            })
        );
        const request = new NextRequest(url, { headers: { 'x-forwarded-host': url.host } });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(request.cookies)
        );
        let response;
        try {
            response = await middleware(request);
        } finally {
            cookiesSpy.mockRestore();
        }

        const rewrite = response.headers.get('x-middleware-rewrite');
        expect(rewrite).not.toBeNull();
        expect(new URL(rewrite!).pathname).toEndWith('/sites%2Fstatic%2Fpage');
    });
});
