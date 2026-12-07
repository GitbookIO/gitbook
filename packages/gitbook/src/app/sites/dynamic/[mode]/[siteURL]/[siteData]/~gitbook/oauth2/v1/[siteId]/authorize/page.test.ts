import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import * as nextHeaders from 'next/headers';

import * as appUtils from '@/app/utils';
import type { GitBookSiteContext } from '@/lib/context';
import { MiddlewareHeaders } from '@/lib/middleware';
import { getVisitorAuthCookieName, getVisitorAuthCookieValue } from '@/lib/visitors';

afterAll(() => mock.restore());

const realGlobals = await import('@/lib/env/globals');
mock.module('@/lib/env/globals', () => ({
    ...realGlobals,
    GITBOOK_SITE_OAUTH_SIGNING_SECRET: 'test-signing-secret',
}));

const { default: Page } = await import('./page');
const { submitSiteOAuthConsent } = await import('@/components/SiteOAuthConsent/actions');

const RESOLVED_SITE_ID = 'site_resolved';
const OTHER_SITE_ID = 'site_other';
const DECISION_INPUT = {
    consentSessionId: 'consent-session',
    decision: 'approve' as const,
    trusted: false,
};

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;
let headersSpy: ReturnType<typeof spyOn<typeof nextHeaders, 'headers'>>;
let cookiesSpy: ReturnType<typeof spyOn<typeof nextHeaders, 'cookies'>>;
let contextSpy: ReturnType<typeof spyOn<typeof appUtils, 'getDynamicSiteContext'>>;

beforeEach(() => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        if (String(input).endsWith('/consent/start')) {
            return Response.json({
                consentSessionId: 'consent-session',
                client: { name: 'Client', verified: true },
                scopes: [],
                redirectUri: 'https://client.example.com/callback',
            });
        }
        return Response.json({ redirectURL: 'https://client.example.com/callback?code=1' });
    });
    headersSpy = spyOn(nextHeaders, 'headers').mockResolvedValue(
        new Headers({
            [MiddlewareHeaders.SiteRequestURL]: 'https://docs.example.com/',
            [MiddlewareHeaders.SiteURLData]: JSON.stringify({ site: RESOLVED_SITE_ID }),
        }) as Awaited<ReturnType<typeof nextHeaders.headers>>
    );
    cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue({
        getAll: () => [
            {
                name: getVisitorAuthCookieName('/'),
                value: getVisitorAuthCookieValue('/', 'visitor-jwt'),
            },
        ],
    } as unknown as Awaited<ReturnType<typeof nextHeaders.cookies>>);
    contextSpy = spyOn(appUtils, 'getDynamicSiteContext').mockResolvedValue({
        context: { site: { id: RESOLVED_SITE_ID } } as GitBookSiteContext,
        visitorAuthClaims: {},
    });
});

afterEach(() => {
    fetchSpy.mockRestore();
    headersSpy.mockRestore();
    cookiesSpy.mockRestore();
    contextSpy.mockRestore();
});

function renderPage(siteId: string) {
    return Page({
        params: Promise.resolve({ mode: 'url-host', siteURL: '', siteData: '', siteId }),
        searchParams: Promise.resolve({ gb_oauth_state: 'interaction' }),
    });
}

function consentRequestURLs() {
    return fetchSpy.mock.calls.map(([input]) => String(input));
}

describe('Site OAuth consent start', () => {
    it('starts consent for the resolved site', async () => {
        await renderPage(RESOLVED_SITE_ID);

        expect(consentRequestURLs()).toEqual([
            `${realGlobals.GITBOOK_OAUTH_SERVER_URL}/${RESOLVED_SITE_ID}/consent/start`,
        ]);
    });

    it('refuses a route site that is not the resolved site', async () => {
        await expect(renderPage(OTHER_SITE_ID)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');

        expect(consentRequestURLs()).toEqual([]);
    });
});

describe('Site OAuth consent decision', () => {
    it('submits the decision for the resolved site, ignoring a site id sent by the client', async () => {
        const input = {
            siteId: OTHER_SITE_ID,
            consentSessionId: 'consent-session',
            decision: 'approve' as const,
            trusted: false,
        };

        expect(await submitSiteOAuthConsent(input)).toEqual({
            redirectURL: 'https://client.example.com/callback?code=1',
        });
        expect(consentRequestURLs()).toEqual([
            `${realGlobals.GITBOOK_OAUTH_SERVER_URL}/${RESOLVED_SITE_ID}/consent/decision`,
        ]);
    });

    it.each([
        'javascript:alert(1)',
        'java\tscript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'about:blank',
        'http://example.com/callback?code=1',
        '//evil.example.com/callback',
    ])('refuses to return the redirect URL %p', async (redirectURL) => {
        fetchSpy.mockImplementation(async () => Response.json({ redirectURL }));

        expect(await submitSiteOAuthConsent(DECISION_INPUT)).toEqual({
            error: 'auth_error_failed',
        });
    });

    it('refuses a blocked redirect URL on deny', async () => {
        fetchSpy.mockImplementation(async () =>
            Response.json({ redirectURL: 'javascript:alert(1)' })
        );

        expect(await submitSiteOAuthConsent({ ...DECISION_INPUT, decision: 'deny' })).toEqual({
            error: 'auth_error_failed',
        });
    });

    it.each([
        'http://localhost:3000/callback?code=1',
        'http://127.0.0.1:8080/callback?code=1',
        'http://[::1]:8080/callback?code=1',
        'cursor://anysphere.cursor-mcp/oauth/callback?code=1',
        'com.example.app:/oauth/callback?code=1',
    ])('returns the client redirect URL %p', async (redirectURL) => {
        fetchSpy.mockImplementation(async () => Response.json({ redirectURL }));

        expect(await submitSiteOAuthConsent(DECISION_INPUT)).toEqual({ redirectURL });
    });

    it('preserves the error and state parameters on deny', async () => {
        const denyURL = 'https://client.example.com/callback?error=access_denied&state=opaque';
        fetchSpy.mockImplementation(async () => Response.json({ redirectURL: denyURL }));

        expect(await submitSiteOAuthConsent({ ...DECISION_INPUT, decision: 'deny' })).toEqual({
            redirectURL: denyURL,
        });
    });

    it('returns the serialized URL for scheme-without-slashes web redirects', async () => {
        fetchSpy.mockImplementation(async () => Response.json({ redirectURL: 'https:callback' }));

        expect(await submitSiteOAuthConsent(DECISION_INPUT)).toEqual({
            redirectURL: 'https://callback/',
        });
    });

    it('submits nothing without the site resolved by the middleware', async () => {
        headersSpy.mockResolvedValue(
            new Headers() as Awaited<ReturnType<typeof nextHeaders.headers>>
        );
        const input = {
            siteId: OTHER_SITE_ID,
            consentSessionId: 'consent-session',
            decision: 'approve' as const,
            trusted: false,
        };

        await expect(submitSiteOAuthConsent(input)).rejects.toThrow(
            'Site URL data is not set by the middleware'
        );
        expect(consentRequestURLs()).toEqual([]);
    });
});
