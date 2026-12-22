import { isAIAgent } from '@vercel/agent-readability';
import Negotiator from 'negotiator';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import rison from 'rison';
import { getDomain } from 'tldts';

import {
    ContentType,
    CustomizationDefaultThemeMode,
    CustomizationThemeMode,
    type PublishedContentRedirect,
    SiteInsightsDisplayContext,
    type SiteInsightsEventLocation,
    SiteInsightsLLMSVariant,
    SiteInsightsMarkdownSource,
} from '@gitbook/api';

import {
    type ServerInsightsEventInput,
    getXForwardedFor,
    serveProxyAnalyticsEvent,
    trackServerInsightsEvents,
} from './lib/tracking';
import { AI_CATALOG_PATH, AI_CATALOG_WELL_KNOWN_PATH } from '@/lib/aiCatalog/paths';
import { getAPITokenFromCookies, getAPITokenResponseCookies } from '@/lib/api-token-cookie';
import { type AskVisitorAgent, getAskVisitorAgent } from '@/lib/ask-visitor';
import { MAX_CHUNKED_COOKIE_LENGTH } from '@/lib/chunked-cookies';
import type { SiteURLData } from '@/lib/context';
import { getContentSecurityPolicy } from '@/lib/csp';
import { validateSerializedCustomization } from '@/lib/customization';
import {
    DataFetcherError,
    type PublishedSiteContent,
    apiClient,
    getVisitorAuthBasePath,
    lookupPublishedContentByUrl,
    normalizeRequestURL,
    throwIfDataError,
} from '@/lib/data';
import {
    GITBOOK_API_URL,
    GITBOOK_DISABLE_INSIGHTS,
    isGitBookAssetsHostURL,
    isGitBookHostURL,
} from '@/lib/env';
import { getFileProxyToken } from '@/lib/file-proxy';
import {
    GITBOOK_URL_HEADER,
    GITBOOK_URL_SIGNATURE_HEADER,
    type GitBookURLSignatureStatus,
    getGitBookURLSignatureStatus,
    getGitBookURLSigningSecret,
    isUnsignedGitBookURLAllowed,
    logGitBookURLSignatureStatus,
} from '@/lib/gitbook-url-signature';
import { getImageResizingContextId } from '@/lib/images';
import { isAITrainingOrIndexingRequest } from '@/lib/indexing-crawlers';
import { getLogger } from '@/lib/logger';
import { MCP_SERVER_CARD_PATH, MCP_SERVER_CARD_WELL_KNOWN_PATH } from '@/lib/mcp/paths';
import { MiddlewareHeaders } from '@/lib/middleware';
import {
    createOAuthProtectedResourceMetadataResponse,
    createOAuthProtectedResourceUnauthResponse,
    handleUnauthedOAuthProtectedResourceRequest,
    isOAuthProtectedResourceMetadataRequest,
    isOAuthProtectedResourceMetadataRequestForAuthEndpoint,
    isOAuthProtectedResourceRequest,
} from '@/lib/oauth-protected';
import {
    hasRevisionSelector,
    removeLeadingSlash,
    removeTrailingSlash,
    withTrailingSlash,
} from '@/lib/paths';
import {
    getPreviewCookieResponse,
    getPreviewRequestIdentifier,
    isPreviewRequest,
    parsePreviewCustomizationCookie,
    serializePreviewCustomizationCookie,
} from '@/lib/preview';
import {
    DISALLOW_ALL_ROBOTS_TXT_LINES,
    createRobotsTxtResponse,
    isRobotsTxtRequest,
} from '@/lib/robots';
import {
    UPDATES_FILTER_SEARCH_PARAM,
    UPDATES_PAGE_SEARCH_PARAM,
    parseUpdatesPageParam,
} from '@/lib/updates-url';
import { isEntityId } from '@/lib/utils';
import { VISITOR_COUNTRY_PATH } from '@/lib/visitor-country';
import {
    type ResponseCookies,
    getPathScopedCookieName,
    getResponseCookiesForVisitorAuth,
    getVisitorCountryData,
    getVisitorCountryResponseCookie,
    getVisitorData,
    getVisitorTokenFromCookies,
    getVisitorType,
    isRevalidationRequest,
    normalizeVisitorURL,
    serveVisitorClaimsDataRequest,
    serveVisitorCountryRequest,
} from '@/lib/visitors';
import { waitUntil } from '@/lib/waitUntil';
import { serveCookieBannerEvent } from '@/routes/cookie-banner-event';
import { serveProxiedFile } from '@/routes/file-proxy';
import { serveResizedImage } from '@/routes/image';
export const config = {
    matcher: [
        '/((?!_next/static|_next/image|~gitbook/static|~gitbook/revalidate|~gitbook/monitoring|~scalar/proxy).*)',
    ],
};

type URLWithMode = { url: URL; mode: 'url' | 'url-host' };

const REVISION_ROBOTS_TAG = 'noindex, nofollow';
const DIRECT_SEARCH_PATH = /\/~gitbook\/search-direct\/orgs\/([^/]*)\/sites\/([^/]*)\/?$/;
const DIRECT_SEARCH_PASS =
    /^[a-zA-Z0-9_-]+\.\.[a-zA-Z0-9_-]{16}\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]{22}$/;
const DIRECT_SEARCH_TIMEOUT_MS = 5_000;

export async function middleware(request: NextRequest) {
    try {
        const requestURL = new URL(request.url);
        if (!(await isGitBookURLHeaderTrusted(request.headers))) {
            return new Response('Invalid x-gitbook-url signature', {
                status: 403,
                headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
            });
        }
        const siteURL = getSiteURLFromRequest(request);
        const directSearch = siteURL?.url.pathname.match(DIRECT_SEARCH_PATH);
        if (directSearch) {
            return await serveDirectSearch(request, directSearch[1], directSearch[2]);
        }

        // Reject malicious requests
        const rejectResponse = await validateServerActionRequest(request);
        if (rejectResponse) {
            return rejectResponse;
        }

        const siteResponse = await serveSiteRoutes(requestURL, request, siteURL);
        const response = siteResponse ?? (await serveSpacePDFRoutes(requestURL, request));
        if (response) {
            return response;
        }

        // Internal routes trust their params, so they must only be reached through our rewrites.
        if (!siteURL && isInternalRoutePath(requestURL.pathname)) {
            return new Response('Not found', {
                status: 404,
                headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' },
            });
        }

        return NextResponse.next({
            request: {
                headers: createSanitizedRequestHeaders(request.headers),
            },
        });
    } catch (error) {
        return serveErrorResponse(error as Error);
    }
}

const INTERNAL_ROUTE_PREFIXES = ['sites', '~space', '~site'];

/**
 * Whether a pathname targets an App Router route that only our own rewrites should reach.
 */
function isInternalRoutePath(pathname: string): boolean {
    // Only ASCII escapes can spell a prefix; decoding them alone never throws on malformed input.
    let decoded = pathname;
    for (let i = 0; i < 3; i++) {
        const next = decoded.replace(/%([0-7][0-9a-f])/gi, (_, hex: string) =>
            String.fromCharCode(Number.parseInt(hex, 16))
        );
        if (next === decoded) {
            break;
        }
        decoded = next;
    }

    const segments: string[] = [];
    for (const segment of decoded.replace(/\\/g, '/').split('/')) {
        if (segment === '' || segment === '.') {
            continue;
        }
        if (segment === '..') {
            segments.pop();
            continue;
        }
        segments.push(segment);
    }

    const first = segments[0]?.toLowerCase();
    return first !== undefined && INTERNAL_ROUTE_PREFIXES.includes(first);
}

async function validateServerActionRequest(request: NextRequest) {
    // First thing we need to do is validate that the header is in a correct format.
    if (request.headers.has('next-action')) {
        // A server action id is a 1-byte hex string (2 chars) followed by a 20-byte SHA1 hash (40 chars) = 42 total characters.
        // For ref https://github.com/vercel/next.js/blob/db561cb924cbea0f3384e89f251fc443a8aec1ae/crates/next-custom-transforms/src/transforms/server_actions.rs#L266-L268
        const regex = /^[a-fA-F0-9]{42}$/;
        const match = request.headers.get('next-action')?.match(regex);
        if (!match) {
            return new Response('Invalid request', {
                status: 400,
                headers: { 'content-type': 'text/plain' },
            });
        }

        // We need to reject incorrect server actions requests
        // We do not do it in cloudflare workers as there is a bug that prevents us from reading the request body.
        if (process.env.GITBOOK_RUNTIME !== 'cloudflare') {
            // We just test that the json body is parseable
            try {
                const clonedRequest = request.clone();
                await clonedRequest.json();
            } catch (e) {
                console.warn('Invalid server action request', e);
                // If the body is not parseable, we reject the request
                return new Response('Invalid request', {
                    status: 400,
                    headers: { 'content-type': 'text/plain' },
                });
            }
        }
    }
}

/**
 * Filter malicious requests.
 * @param requestURL The URL of the request to filter.
 * @returns True if the request is malicious, false otherwise.
 */
function shouldFilterMaliciousRequests(requestURL: URL): boolean {
    // We want to filter hostnames that contains a port here as this is likely a malicious request.
    if (requestURL.host.includes(':')) {
        return true;
    }
    // These requests will be rejected by the API anyway, we might as well do it right away.
    if (requestURL.pathname.endsWith(';.jsp')) {
        return true;
    }

    return false;
}

/**
 * Handle request that are targetting the site routes group.
 */
async function serveSiteRoutes(requestURL: URL, request: NextRequest, match: URLWithMode | null) {
    if (!match) {
        return null;
    }

    const response = await serveSiteRequest(requestURL, request, match);
    if (
        response &&
        hasRevisionSelector(match.url.pathname) &&
        !response.headers.has('x-robots-tag')
    ) {
        const revisionResponse = new Response(response.body, response);
        revisionResponse.headers.set('x-robots-tag', REVISION_ROBOTS_TAG);
        return revisionResponse;
    }
    return response;
}

async function serveDirectSearch(request: NextRequest, organizationId = '', siteId = '') {
    const responseHeaders = new Headers({
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
    });
    if (request.method !== 'POST') {
        responseHeaders.set('Allow', 'POST');
        return new Response(null, { status: 405, headers: responseHeaders });
    }
    if (!isEntityId(organizationId) || !isEntityId(siteId)) {
        return new Response(null, { status: 400, headers: responseHeaders });
    }
    const pass = request.headers.get('x-gitbook-search-pass');
    if (!pass || !DIRECT_SEARCH_PASS.test(pass)) {
        return new Response(null, { status: 401, headers: responseHeaders });
    }

    const headers = new Headers({
        Authorization: `Bearer ${pass}`,
        'Content-Type': 'application/json',
    });
    const userAgent = request.headers.get('User-Agent');
    if (userAgent) headers.set('User-Agent', userAgent);
    const ip = request.headers.get('x-gitbook-ip') ?? getXForwardedFor(request.headers);
    if (ip) headers.set('X-Forwarded-For', ip);

    const controller = new AbortController();
    const abort = () => controller.abort();
    if (request.signal.aborted) {
        abort();
    }
    request.signal.addEventListener('abort', abort, { once: true });
    const timeout = setTimeout(abort, DIRECT_SEARCH_TIMEOUT_MS);
    const startedAt = performance.now();
    try {
        const upstream = await fetch(
            `${removeTrailingSlash(GITBOOK_API_URL)}/v1/orgs/${organizationId}/sites/${siteId}/search`,
            {
                method: 'POST',
                headers,
                body: request.body,
                redirect: 'manual',
                signal: controller.signal,
                duplex: 'half',
            } as RequestInit
        );
        let responseBody: ArrayBuffer | null = null;
        if (upstream.status !== 204 && upstream.status !== 205 && upstream.status !== 304) {
            responseBody = await upstream.arrayBuffer();
        }
        responseHeaders.set(
            'Server-Timing',
            `api;dur=${Math.round(performance.now() - startedAt)}`
        );
        for (const name of [
            'Content-Type',
            'Retry-After',
            'X-RateLimit-Scope',
            'X-RateLimit-Reset',
        ]) {
            const value = upstream.headers.get(name);
            if (value !== null) responseHeaders.set(name, value);
        }
        return new Response(responseBody, { status: upstream.status, headers: responseHeaders });
    } catch {
        responseHeaders.set(
            'Server-Timing',
            `api;dur=${Math.round(performance.now() - startedAt)}`
        );
        getLogger().subLogger('directSiteSearch').warn('Direct search upstream failed', {
            status: 502,
            organizationId,
            siteId,
        });
        return new Response(null, { status: 502, headers: responseHeaders });
    } finally {
        clearTimeout(timeout);
        request.signal.removeEventListener('abort', abort);
    }
}

async function serveSiteRequest(requestURL: URL, request: NextRequest, match: URLWithMode) {
    const { url: siteRequestURL, mode } = match;

    if (isAITrainingOrIndexingRequest(request)) {
        return new Response('This endpoint is not intended for AI training or indexing.', {
            status: 403,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
    }

    // Normalize URL after extracting the URL from the request to make sure the client is redirected to the proper one
    const normalization = normalizeRequestURL(siteRequestURL, mode, request.method);
    if (normalization instanceof Response) {
        const location = normalization.headers.get('location');
        if (location && hasRevisionSelector(new URL(location).pathname)) {
            const headers = new Headers(normalization.headers);
            headers.set('x-robots-tag', REVISION_ROBOTS_TAG);
            return NextResponse.redirect(location, {
                status: normalization.status,
                headers,
            });
        }
        return normalization;
    }
    const isNormalizedURL = normalization.isNormalized;

    const imagesContextId = getImageResizingContextId(siteRequestURL);
    /**
     * Serve image resizing requests (all requests containing `/~gitbook/image`).
     * All URLs containing `/~gitbook/image` are rewritten to `/~gitbook/image`
     * and serve from a single route handler.
     *
     * In GitBook v1: image resizing was done at the root of the hostname (docs.company.com/~gitbook/image)
     * In GitBook v2: image resizing is done at the content level (docs.company.com/section/variant/~gitbook/image)
     */
    if (siteRequestURL.pathname.endsWith('/~gitbook/image')) {
        return await serveResizedImage(request, {
            imagesContextId: imagesContextId,
        });
    }

    //Forwards analytics events
    if (siteRequestURL.pathname.endsWith('/~gitbook/__evt')) {
        if (GITBOOK_DISABLE_INSIGHTS) {
            return new Response(null, { status: 204 });
        }
        // The token cookie is httpOnly: only this request can read it for the events.
        const visitorToken = getVisitorTokenFromCookies({
            cookies: request.cookies.getAll(),
            url: siteRequestURL,
        });
        return await serveProxyAnalyticsEvent({ request, visitorToken: visitorToken?.token });
    }

    if (siteRequestURL.pathname.endsWith('/~gitbook/cookie-banner')) {
        if (GITBOOK_DISABLE_INSIGHTS) {
            return new Response(null, { status: 204 });
        }
        return await serveCookieBannerEvent(request);
    }

    // We want to filter hostnames that contains a port here as this is likely a malicious request.
    if (shouldFilterMaliciousRequests(siteRequestURL)) {
        return new Response('Invalid request', {
            status: 400,
            headers: { 'content-type': 'text/plain' },
        });
    }

    // Handler that returns visitor data for the app to consume.
    if (siteRequestURL.pathname.endsWith('/~gitbook/visitor')) {
        const previewAPIToken = isPreviewRequest(siteRequestURL)
            ? getAPITokenFromCookies(
                  request.cookies.getAll(),
                  getAPITokenCookieName(getPreviewScopePath(siteRequestURL))
              )
            : undefined;
        return serveVisitorClaimsDataRequest(request, siteRequestURL, previewAPIToken);
    }
    if (siteRequestURL.pathname.endsWith(`/${VISITOR_COUNTRY_PATH}`)) {
        return serveVisitorCountryRequest(request, siteRequestURL);
    }

    //
    // Detect and extract the visitor authentication token from the request
    //
    const { visitorToken, unsignedClaims, visitorParamsCookie } = getVisitorData({
        cookies: request.cookies.getAll(),
        headers: request.headers,
        url: siteRequestURL,
    });

    //
    // Strip the tracking header to prevent users providing it themselves.
    //
    request.headers.delete('x-gitbook-disable-tracking');

    // The country picker's choice is honoured on every site: the lookup doesn't return the
    // customization that enables the picker, and fetching it here would slow down every request.
    const visitorCountry = getVisitorCountryData({
        cookies: request.cookies.getAll(),
        headers: request.headers,
        url: siteRequestURL,
    });

    const withAPIToken = async (apiToken: string | null) => {
        const lookup = await lookupPublishedContentByUrl({
            url: siteRequestURL.toString(),
            visitorPayload: {
                jwtToken: visitorToken?.token ?? undefined,
                unsignedClaims,
                type: getVisitorType(request),
                ...(visitorCountry.country ? { country: visitorCountry.country } : {}),
            },
            // When the visitor auth token is pulled from the cookie, set redirectOnError when calling resolvePublishedContentByUrl to allow
            // redirecting when the token is invalid as we could be dealing with stale token stored in the cookie.
            // For example when the VA backend signature has changed but the token stored in the cookie is not yet expired.
            redirectOnError: visitorToken?.source === 'visitor-auth-cookie',

            // Use the API token passed in the request, if any
            // as it could be used for .preview hostnames
            apiToken,
        });

        // A bearer token rejected on an OAuth protected resource (like MCP) gets the same challenge
        // as a missing one, so the client knows to authorize again.
        if (
            lookup.error?.code === 401 &&
            visitorToken?.source === 'visitor-oauth-protected' &&
            isOAuthProtectedResourceRequest(siteRequestURL) &&
            !isOAuthProtectedResourceMetadataRequest(siteRequestURL)
        ) {
            return createOAuthProtectedResourceUnauthResponse({ siteRequestURL, urlMode: mode });
        }

        const siteURLData = throwIfDataError(lookup);

        const cookies: ResponseCookies = visitorParamsCookie
            ? [
                  // If visitor.* params were passed to the site URL, include a session cookie to persist these params across navigation.
                  visitorParamsCookie,
              ]
            : [];

        //
        // Handle redirects
        //
        if (isPublishedContentRedirect(siteURLData)) {
            /**
             * When it is an unauthenticated request to an OAuth protected resources (like MCP) in an authenticated sites
             * we handle it through an OAuth Protected Resource flow (RFC 9728).
             */
            if (
                siteURLData.target === 'external' &&
                isOAuthProtectedResourceRequest(siteRequestURL)
            ) {
                return handleUnauthedOAuthProtectedResourceRequest({
                    siteRequestURL,
                    siteURLData,
                    urlMode: mode,
                });
            }

            // Crawlers can't sign in: redirecting them to the login page makes search engines
            // report a broken robots.txt and keep crawling, so tell them to stay away instead.
            if (siteURLData.target === 'external' && isRobotsTxtRequest(siteRequestURL)) {
                return createRobotsTxtResponse(DISALLOW_ALL_ROBOTS_TXT_LINES);
            }

            // When it is a server action, we cannot just return a redirect response as it may cause CORS issues on redirect.
            // For these cases, we return a 303 response with an `X-Action-Redirect` header that the client can handle.
            // This is what server actions do when returning a redirect response.
            const isServerAction = request.headers.has('next-action') && request.method === 'POST';
            const createRedirectResponse = (url: string) =>
                isServerAction
                    ? new NextResponse(null, {
                          status: 303,
                          headers: {
                              'X-Action-Redirect': `${url};push`,
                              'Content-Security-Policy': getContentSecurityPolicy(),
                          },
                      })
                    : NextResponse.redirect(url);
            // oxlint-disable-next-line no-console
            console.log('redirect', siteURLData.redirect);
            if (siteURLData.target === 'content') {
                const redirectURL = new URL(siteURLData.redirect, request.url);
                let contentRedirect = new URL(redirectURL);

                // For content redirects, we redirect using the /url/:url format
                // during development and testing in 'url' mode.
                if (mode === 'url') {
                    contentRedirect = new URL(
                        `/url/${redirectURL.host}${redirectURL.pathname}${redirectURL.search}`,
                        request.url
                    );
                }

                if (!isPreviewRequest(siteRequestURL) && isPreviewRequest(redirectURL)) {
                    getLogger().info('Redirected disabled published preview to the preview domain');
                } else {
                    // Keep the same search params as the original request
                    // as it might contain a VA token
                    contentRedirect.search = request.nextUrl.search;
                }

                return createRedirectResponse(contentRedirect.toString());
            }

            return createRedirectResponse(siteURLData.redirect);
        }

        if (visitorCountry.choiceFromParam) {
            cookies.push(
                getVisitorCountryResponseCookie({
                    // Proxied requests can't read back a cookie scoped to the resolved base path.
                    siteBasePath: getVisitorAuthBasePath(siteRequestURL, siteURLData),
                    country: visitorCountry.choiceFromParam.country,
                    headers: request.headers,
                })
            );
        }

        // Handles OAuth protected resource metadata for non-VA adaptive content sites.
        // Only the `~gitbook/mcp/auth` endpoint advertises auth here; the base `~gitbook/mcp`
        // endpoint stays public so clients doing proactive PRM discovery don't start an OAuth
        // flow against an endpoint that never issues a challenge.
        if (isOAuthProtectedResourceMetadataRequestForAuthEndpoint(siteRequestURL)) {
            return createOAuthProtectedResourceMetadataResponse({
                siteRequestURL,
                siteId: siteURLData.site,
                urlMode: mode,
                canonicalURL: siteURLData.canonicalUrl,
            });
        }

        // We use the host/origin from the canonical URL to ensure the links are
        // correctly generated when the site is proxied. e.g. https://proxy.gitbook.com/site/siteId/...
        const siteCanonicalURL = new URL(siteURLData.canonicalUrl);

        let incomingURL = requestURL;
        // For cases where the site is proxied, we use the canonical URL
        // as the incoming URL along with all the search params from the request.
        if (mode !== 'url') {
            incomingURL = siteCanonicalURL;
            incomingURL.search = requestURL.search;
        }
        //
        // Make sure the URL is clean of any va token after a successful lookup,
        // and of any visitor.* params that may have been passed to the URL.
        // Proxied requests that were not normalized are also redirected here, to the canonical URL.
        //
        // We only redirect if the request is not coming from the revalidation worker, as we don't
        // want to redirect in that case. It can carry unsigned claims without any token, so we rely
        // on the request headers rather than on the visitor token source.
        //
        // The token and the visitor.* params value are stored in cookies that are set
        // on the redirect response.
        //
        const normalizedVisitorURL = normalizeVisitorURL(incomingURL);
        if (
            (!isNormalizedURL || normalizedVisitorURL.toString() !== incomingURL.toString()) &&
            !isRevalidationRequest(request.headers)
        ) {
            if (visitorToken?.source === 'url') {
                cookies.push(
                    ...getResponseCookiesForVisitorAuth({
                        basePath: getVisitorAuthBasePath(siteRequestURL, siteURLData),
                        visitorTokenLookup: visitorToken,
                        requestCookies: request.cookies.getAll(),
                        requestHeaders: request.headers,
                    })
                );
            }

            return writeResponseCookies(
                NextResponse.redirect(normalizedVisitorURL.toString()),
                cookies
            );
        }

        if (isSearchPrewarmRequest(siteURLData)) {
            return await serveSearchPrewarm(request, siteURLData);
        }

        if (isSearchPassRequest(siteURLData)) {
            return await serveSearchPass(request, siteURLData, visitorToken?.token);
        }

        const fileProxyToken = getFileProxyToken(siteURLData.pathname);
        if (fileProxyToken) {
            return await serveProxiedFile(request, fileProxyToken, siteURLData);
        }

        //
        // Render and serve the content
        //

        // Query parameters such as a customization override or theme can require a dynamic route.
        let routeType: 'dynamic' | 'static' = 'static';

        // We pick only stable data from the siteURL data to prevent re-rendering of
        // the root layout when changing pages..
        const stableSiteURLData: SiteURLData = {
            site: siteURLData.site,
            siteSection: siteURLData.siteSection,
            siteSpace: siteURLData.siteSpace,
            siteBasePath: siteURLData.siteBasePath,
            basePath: siteURLData.basePath,
            space: siteURLData.space,
            organization: siteURLData.organization,
            ...getPreviewedContent(siteURLData),
            shareKey: siteURLData.shareKey,
            preview: siteURLData.preview,
            apiToken: siteURLData.apiToken,
            imagesContextId: imagesContextId,
            contextId: siteURLData.contextId,
            isFallback: requestURL.searchParams.get('fallback') === 'true' ? true : undefined,
            noIndexSearch:
                Boolean(process.env.GITBOOK_BLOCK_SEARCH_INDEXATION) &&
                !requestURL.searchParams.has('x-gitbook-search-indexation')
                    ? true
                    : undefined,
            isLoggedInVisitor: visitorToken ? true : undefined,
            displayAgentInstructions:
                requestURL.searchParams.get('displayAgentInstructions') === 'false'
                    ? false
                    : undefined,
        };

        const requestHeaders = createSanitizedRequestHeaders(request.headers);
        requestHeaders.set(MiddlewareHeaders.RouteType, routeType);
        requestHeaders.set(MiddlewareHeaders.URLMode, mode);
        requestHeaders.set(
            MiddlewareHeaders.SiteURL,
            `${siteCanonicalURL.origin}${siteURLData.basePath}`
        );
        requestHeaders.set(
            MiddlewareHeaders.SiteRequestURL,
            `${siteRequestURL.origin}${siteRequestURL.pathname}`
        );
        requestHeaders.set(MiddlewareHeaders.SiteURLData, JSON.stringify(stableSiteURLData));

        // Preview of customization/theme.
        // The customization override is only honored for a legitimate preview
        // (backend-authoritative `siteURLData.preview`), so an anonymous public request can't
        // force customization — e.g. ai.mode — via the query string or a forged cookie.
        // Preview/test deployments opt in via GITBOOK_ALLOW_CUSTOMIZATION_OVERRIDE to drive it in e2e.
        const allowCustomizationOverride =
            siteURLData.preview || process.env.GITBOOK_ALLOW_CUSTOMIZATION_OVERRIDE === 'true';
        if (allowCustomizationOverride) {
            const customizationCookie = request.cookies.get(MiddlewareHeaders.Customization);
            const customizationParam = siteRequestURL.searchParams.get('customization');
            let customization: string | undefined;
            if (customizationParam !== null) {
                customization = customizationParam;
            } else if (customizationCookie) {
                customization = parsePreviewCustomizationCookie(
                    customizationCookie.value,
                    siteURLData.siteSpace
                );
            }
            if (customization && validateSerializedCustomization(customization)) {
                routeType = 'dynamic';
                // We need to encode the customization headers, otherwise it will fail for some customization values containing non ASCII chars on vercel.
                requestHeaders.set(
                    MiddlewareHeaders.Customization,
                    encodeURIComponent(customization)
                );
                if (siteURLData.preview) {
                    cookies.push(
                        getPreviewCookieResponse({
                            name: MiddlewareHeaders.Customization,
                            value: serializePreviewCustomizationCookie({
                                customization,
                                siteSpace: siteURLData.siteSpace,
                            }),
                            mode,
                            siteRequestURL,
                            siteURLData,
                        })
                    );
                }
            }
        }
        const theme =
            siteRequestURL.searchParams.get('theme') ??
            request.cookies.get(MiddlewareHeaders.Theme)?.value;
        const themeMode =
            theme === CustomizationThemeMode.Dark || theme === CustomizationThemeMode.Light
                ? theme
                : undefined;
        // The theme is applied further down, once the route pathname is known: the docs embed
        // threads it through the route context (staying static), while the main site uses the
        // dynamic header path. RND-11571.

        // We support forcing dynamic routes by setting a `gitbook-dynamic-route` cookie
        // This is useful for testing dynamic routes.
        if (request.cookies.has('gitbook-dynamic-route')) {
            routeType = 'dynamic';
        }

        // Pin x-forwarded-host to this instance so it matches the edge runtime's forwarded host, and only map verified site origins to match it
        requestHeaders.set('x-forwarded-host', request.nextUrl.host);
        const forwardedOrigin = getForwardedOrigin({
            request,
            mode,
            siteRequestURL,
            siteCanonicalURL,
        });
        if (forwardedOrigin) {
            requestHeaders.set('origin', forwardedOrigin);
        }

        const siteURLWithoutProtocol = `${siteCanonicalURL.host}${siteURLData.basePath}`;
        const {
            pathname,
            routeType: routeTypeFromPathname,
            events,
            isAiAgent,
            askVisitorAgent,
            isPage,
        } = encodePathInSiteContent(siteURLData, request);
        routeType = routeTypeFromPathname ?? routeType;
        // Only set for markdown routes, so it becomes part of their static cache key.
        stableSiteURLData.isAiAgent = isAiAgent;
        // Splits the cache of `?ask=` answers per user agent, so each asker is classified correctly.
        stableSiteURLData.askVisitorAgent = askVisitorAgent;

        // Apply a forced theme (`?theme=`/cookie). For the docs embed we thread it through the
        // route context (`embedTheme`) so those routes stay statically rendered — it becomes part
        // of the route's static cache key rather than a dynamic header read. The main site keeps
        // the dynamic header path. RND-11571.
        if (themeMode) {
            const isEmbedRoute =
                pathname === '~gitbook/embed' || pathname.startsWith('~gitbook/embed/');
            if (isEmbedRoute) {
                stableSiteURLData.embedTheme =
                    themeMode === CustomizationThemeMode.Dark
                        ? CustomizationDefaultThemeMode.Dark
                        : CustomizationDefaultThemeMode.Light;
            } else if (routeTypeFromPathname !== 'static') {
                // Markdown, llms.txt, RSS and sitemap routes only exist under `sites/static`, so
                // forcing them dynamic 404s. They don't render a theme anyway. RND-12749.
                routeType = 'dynamic';
                requestHeaders.set(MiddlewareHeaders.Theme, themeMode);
            }
            if (siteURLData.preview) {
                cookies.push(
                    getPreviewCookieResponse({
                        name: MiddlewareHeaders.Theme,
                        value: themeMode,
                        mode,
                        siteRequestURL,
                        siteURLData,
                    })
                );
            }
        }

        if (events && events.length > 0) {
            waitUntil(
                trackServerInsightsEvents({
                    organizationId: siteURLData.organization,
                    siteId: siteURLData.site,
                    events,
                    request: {
                        // A proxied site's request URL is the proxy's (`/sites/site_xxx/...`), not its public one.
                        url: siteCanonicalURL.toString(),
                        headers: requestHeaders,
                    },
                })
            );
        }

        const route = [
            'sites',
            routeType,
            mode,
            encodeURIComponent(siteURLWithoutProtocol),
            encodeURIComponent(
                rison.encode(
                    // rison can't encode undefined values
                    Object.fromEntries(
                        Object.entries(stableSiteURLData).filter(
                            ([_, v]) => typeof v !== 'undefined'
                        )
                    )
                )
            ),
            pathname,
        ].join('/');

        const rewrittenURL = new URL(`/${route}`, request.nextUrl.toString());
        // Preserve the original search params but remove fallback=true if present
        rewrittenURL.search = request.nextUrl.search;
        if (rewrittenURL.searchParams.has('fallback')) {
            rewrittenURL.searchParams.delete('fallback');
        }
        if (rewrittenURL.searchParams.has('displayAgentInstructions')) {
            rewrittenURL.searchParams.delete('displayAgentInstructions');
        }
        if (rewrittenURL.searchParams.has('markdownSource')) {
            rewrittenURL.searchParams.delete('markdownSource');
        }

        const response = NextResponse.rewrite(rewrittenURL, {
            request: {
                headers: requestHeaders,
            },
        });

        // Add Content Security Policy header
        response.headers.set('content-security-policy', getContentSecurityPolicy());
        // Basic security headers
        response.headers.set('strict-transport-security', 'max-age=31536000');
        response.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
        response.headers.set('x-content-type-options', 'nosniff');
        // Debug header
        response.headers.set('x-gitbook-route-type', routeType);
        response.headers.set('x-gitbook-route-site', siteURLWithoutProtocol);

        // noindex search/assistant deep links, kept crawlable so Google sees the directive.
        if (rewrittenURL.searchParams.has('ask') || rewrittenURL.searchParams.has('q')) {
            response.headers.set('x-robots-tag', 'none');
        } else if (siteURLData.siteChangeRequest || hasRevisionSelector(siteURLData.basePath)) {
            response.headers.set('x-robots-tag', REVISION_ROBOTS_TAG);
        } else if (rewrittenURL.searchParams.has(UPDATES_FILTER_SEARCH_PARAM)) {
            response.headers.set('x-robots-tag', 'noindex, follow');
        }

        // Allow cross-origin requests from the same parent domain as the site.
        const allowedOrigin = getAllowedCORSOrigin(request, siteCanonicalURL);
        if (allowedOrigin) {
            response.headers.set('access-control-allow-origin', allowedOrigin);
            response.headers.set('access-control-allow-credentials', 'true');
        }

        // AI related headers
        if (isPage) {
            // Point agents to the most specific llms.txt that is always served for this page.
            const llmsTxtURL = new URL(
                'llms.txt',
                `${siteCanonicalURL.origin}${withTrailingSlash(siteURLData.basePath)}`
            );
            response.headers.append('link', `<${llmsTxtURL.toString()}>; rel="describedby"`);
        }
        // This one is technically useless, but is used by a bunch of scoring systems
        response.headers.set(
            'vary',
            'rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, accept-encoding, accept'
        );

        // When we use adaptive content, we want to ensure that the cache is not used at all on the client side.
        // Vercel already set this header, this is needed in OpenNext.
        if (pathname === '~gitbook/auth/logout') {
            response.headers.set('cache-control', 'no-store');
        } else if (
            siteURLData.contextId &&
            !siteRequestURL.pathname.endsWith('~gitbook/site-index')
        ) {
            response.headers.set('cache-control', 'public, max-age=0, must-revalidate');
        }

        // The sites OAuth consent screen carries a security decision: lock it down so it can't be
        // framed, cached, or leak the client's redirect URI via the Referer header.
        if (pathname.match(/^~gitbook\/oauth2\/v1\/[^/]+\/authorize$/)) {
            response.headers.set(
                'content-security-policy',
                getContentSecurityPolicy().replace(
                    /frame-ancestors[^;]*;/,
                    "frame-ancestors 'none';"
                )
            );
            response.headers.set('x-frame-options', 'DENY');
            response.headers.set('referrer-policy', 'no-referrer');
            response.headers.set('cache-control', 'no-store');
        }

        return writeResponseCookies(response, cookies);
    };

    // For preview requests like:
    // - https://<GITBOOK_PREVIEW_BASE_URL>/<siteID> requests (ex: https://sites.gitbook.com/preview/site_id/path)
    if (isPreviewRequest(siteRequestURL)) {
        // Do not track page views for preview requests
        request.headers.set('x-gitbook-disable-tracking', 'true');
        return serveWithQueryAPIToken({
            scopePath: getPreviewScopePath(siteRequestURL),
            // We keep the original request URL when using `url` mode
            requestURL: mode === 'url' ? requestURL : siteRequestURL,
            requestCookies: request.cookies,
            serve: withAPIToken,
        });
    }

    return withAPIToken(null);
}

/**
 * Serve routes for PDF export for a space: /~space/:spaceId/~gitbook/pdf
 */
async function serveSpacePDFRoutes(requestURL: URL, request: NextRequest) {
    const pathnameParts = requestURL.pathname.slice(1).split('/');
    if (pathnameParts[0] !== '~space' && pathnameParts[0] !== '~site') {
        return null;
    }

    return serveWithQueryAPIToken({
        scopePath: pathnameParts.slice(0, 2).join('/'),
        requestURL,
        requestCookies: request.cookies,
        serve: async (apiToken) => {
            if (!apiToken) {
                throw new DataFetcherError('Missing API token', 400);
            }
            const requestHeaders = createSanitizedRequestHeaders(request.headers);
            requestHeaders.set(MiddlewareHeaders.APIToken, apiToken);
            // Handle the rest with the router default logic
            return NextResponse.next({
                request: {
                    headers: requestHeaders,
                },
            });
        },
    });
}

/**
 * Serve an error response.
 */
function serveErrorResponse(error: Error) {
    if (error instanceof DataFetcherError) {
        return new Response(error.message, {
            status: error.code,
            headers: { 'content-type': 'text/plain' },
        });
    }

    throw error;
}

/**
 * Path the API token of a preview is scoped to: its site ID.
 */
function getPreviewScopePath(siteRequestURL: URL) {
    return ['preview', getPreviewRequestIdentifier(siteRequestURL)].join('/');
}

function getAPITokenCookieName(scopePath: string) {
    return getPathScopedCookieName('gitbook-api-token', scopePath);
}

/**
 * Serve a response with an API token obtained from the query params.
 */
async function serveWithQueryAPIToken(input: {
    scopePath: string;
    requestURL: URL;
    requestCookies: NextRequest['cookies'];
    serve: (apiToken: string | null) => Promise<Response>;
}) {
    const { scopePath, requestURL, requestCookies, serve } = input;
    // We store the API token in a cookie that is scoped to the specific route
    // to avoid errors when multiple previews are opened in different tabs.
    const cookieName = getAPITokenCookieName(scopePath);

    // Extract a potential GitBook API token passed in the request
    // If found, we redirect to the same URL but with the token in the cookie
    const queryAPIToken = requestURL.searchParams.get('token');
    if (queryAPIToken) {
        if (queryAPIToken.length > MAX_CHUNKED_COOKIE_LENGTH) {
            return new Response('API token is too large', {
                status: 400,
                headers: { 'content-type': 'text/plain' },
            });
        }

        requestURL.searchParams.delete('token');
        return writeResponseCookies(
            NextResponse.redirect(requestURL.toString()),
            getAPITokenResponseCookies({
                cookies: requestCookies.getAll(),
                cookieName,
                apiToken: queryAPIToken,
                options: {
                    httpOnly: true,
                    sameSite: process.env.NODE_ENV === 'production' ? 'none' : undefined,
                    secure: process.env.NODE_ENV === 'production',
                    maxAge: 60 * 60, // 1 hour
                },
            })
        );
    }

    const apiToken = getAPITokenFromCookies(requestCookies.getAll(), cookieName);

    return serve(apiToken ?? null);
}

/**
 * Whether the request's `x-gitbook-url` header, if any, is signed by the GitBook proxy.
 */
async function isGitBookURLHeaderTrusted(headers: Headers): Promise<boolean> {
    const url = headers.get(GITBOOK_URL_HEADER);
    if (!url) {
        return true;
    }
    let status: GitBookURLSignatureStatus;
    try {
        status = await getGitBookURLSignatureStatus({
            url,
            signature: headers.get(GITBOOK_URL_SIGNATURE_HEADER),
            secret: getGitBookURLSigningSecret(),
        });
    } catch (error) {
        getLogger().subLogger('gitbookURLSignature').error('Signature check failed', error);
        return false;
    }
    logGitBookURLSignatureStatus(url, status);
    return status === 'valid' || (status === 'no-secret' && isUnsignedGitBookURLAllowed());
}

/**
 * The URL of the GitBook content can be passed in 3 different ways (in order of priority):
 * - The request has a signed `X-GitBook-URL` header:
 *      URL is taken from the header.
 * - The request has a `X-Forwarded-Host` header:
 *      Host is taken from the header, pathname is taken from the request URL.
 * - The request URL is matching `/url/:url`:
 *      URL is taken from the pathname.
 */
function getSiteURLFromRequest(request: NextRequest): URLWithMode | null {
    const xGitbookUrl = request.headers.get(GITBOOK_URL_HEADER);
    if (xGitbookUrl) {
        return {
            url: appendQueryParams(new URL(xGitbookUrl), request.nextUrl.searchParams),
            mode: 'url-host',
        };
    }

    const isMainHost = isGitBookHostURL(request.url);
    const isAssetsHost = isGitBookAssetsHostURL(request.url);

    // /url/:url requests on the main host
    const prefix = '/url/';
    if (isMainHost && request.nextUrl.pathname.startsWith(prefix)) {
        return {
            url: appendQueryParams(
                new URL(`https://${request.nextUrl.pathname.slice(prefix.length)}`),
                request.nextUrl.searchParams
            ),
            mode: 'url',
        };
    }

    // Skip other requests to main hosts
    if (isMainHost || isAssetsHost) {
        return null;
    }

    const xForwardedHost = request.headers.get('x-forwarded-host');
    // The x-forwarded-host is set by Vercel for all requests
    // so we ignore it if the hostname is the same as the instance one.
    if (xForwardedHost) {
        return {
            url: appendQueryParams(
                new URL(`https://${xForwardedHost}${request.nextUrl.pathname}`),
                request.nextUrl.searchParams
            ),
            mode: 'url-host',
        };
    }

    return null;
}

const RSS_PATH_REGEX = /^((\S+)\/)?rss\.xml$/;
const MARKDOWN_PATH_REGEX = /\.md$/;
const LLMS_FULL_PATH_REGEX = /^llms-full\.txt\/\d+$/;
const PAGE_LLMS_PATH_REGEX = /^(\S+)\/llms\.txt$/;
const EMBED_PAGE_PATH_REGEX = /^~gitbook\/embed\/page(\/(\S*))?$/;
const PATH_ALIASES: Record<string, string> = {
    'sitemap.md': 'llms.txt',
    '.well-known/sitemap.md': 'llms.txt',
    // Scanners probe `.well-known` for a server card even though the MCP extension reserves
    // `<streamable-http-url>/server-card`; both paths serve the same document.
    [MCP_SERVER_CARD_WELL_KNOWN_PATH]: MCP_SERVER_CARD_PATH,
    [AI_CATALOG_WELL_KNOWN_PATH]: AI_CATALOG_PATH,
};

function isSearchPrewarmRequest(siteURLData: PublishedSiteContent) {
    return (
        removeLeadingSlash(removeTrailingSlash(siteURLData.pathname)) === '~gitbook/search-prewarm'
    );
}

/**
 * Warm the site's search index before the visitor types, without rendering a route.
 */
async function serveSearchPrewarm(request: NextRequest, siteURLData: PublishedSiteContent) {
    if (request.method !== 'POST') {
        return new NextResponse(null, { status: 405, headers: { allow: 'POST' } });
    }

    const api = apiClient({ apiToken: siteURLData.apiToken ?? null });
    await waitUntil(api.orgs.prewarmSiteSearch(siteURLData.organization, siteURLData.site));

    return new NextResponse(null, { status: 204 });
}

const SEARCH_PASS_TIMEOUT_MS = 1_500;

function isSearchPassRequest(siteURLData: PublishedSiteContent) {
    return removeLeadingSlash(removeTrailingSlash(siteURLData.pathname)) === '~gitbook/search-pass';
}

/**
 * Give the visitor's browser a short-lived pass to search the site with the API directly.
 */
async function serveSearchPass(
    request: NextRequest,
    siteURLData: PublishedSiteContent,
    visitorToken: string | undefined
) {
    if (request.method !== 'POST') {
        return new NextResponse(null, { status: 405, headers: { allow: 'POST' } });
    }

    const api = apiClient({ apiToken: siteURLData.apiToken ?? null });
    // The published API client has no method for this operation yet.
    const pass = api
        .request({
            path: `/orgs/${siteURLData.organization}/sites/${siteURLData.site}/search/pass`,
            method: 'POST',
            secure: true,
            // The API caps the pass at the visitor token's expiry.
            ...(visitorToken ? { body: { visitorToken }, type: ContentType.Json } : {}),
        })
        .then(
            (response) =>
                response.json() as Promise<{
                    searchPass?: { token?: unknown; expiresAt?: unknown };
                }>
        )
        .catch(() => null);

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const reply = await Promise.race([
        pass,
        new Promise<null>((resolve) => {
            timeout = setTimeout(() => resolve(null), SEARCH_PASS_TIMEOUT_MS);
        }),
    ]);
    clearTimeout(timeout);

    const { token, expiresAt } = reply?.searchPass ?? {};
    // The browser adds this lifetime to its own clock, so its clock skew does not matter.
    const expiresIn =
        typeof expiresAt === 'string' ? Date.parse(expiresAt) - Date.now() : Number.NaN;
    if (typeof token !== 'string' || !token || !(expiresIn > 0)) {
        return new NextResponse(null, {
            status: 204,
            headers: { 'cache-control': 'private, no-store' },
        });
    }

    return NextResponse.json(
        { token, expiresIn },
        { headers: { 'cache-control': 'private, no-store' } }
    );
}

/**
 * Encode path in a site content.
 * Special paths are not encoded and passed to be handled by the route handlers.
 */
function encodePathInSiteContent(
    siteURLData: PublishedSiteContent,
    request: Request
): {
    pathname: string;
    routeType?: 'static' | 'dynamic';
    events?: ServerInsightsEventInput[] | undefined;
    /** Only set for markdown routes, where the output depends on the visitor being an agent. */
    isAiAgent?: boolean;
    /** Only set for the ask route, where the API classifies the asker from these headers. */
    askVisitorAgent?: AskVisitorAgent;
    /** Set for pages, which are listed in the llms.txt of their site space. */
    isPage?: boolean;
} {
    let pathname = removeLeadingSlash(removeTrailingSlash(siteURLData.pathname));

    const eventLocation: Partial<SiteInsightsEventLocation> = {
        siteSection: siteURLData.siteSection,
        siteSpace: siteURLData.siteSpace,
        siteShareKey: siteURLData.shareKey,
        space: siteURLData.space,
        revision: getPreviewedContent(siteURLData).revision,
        displayContext: SiteInsightsDisplayContext.Server,
    };

    if (pathname.match(/^~gitbook\/ogimage\/\S+$/)) {
        return { pathname };
    }

    // The sites OAuth consent screen is rendered dynamically per request (client details, visitor).
    if (pathname.match(/^~gitbook\/oauth2\/v1\/[^/]+\/authorize$/)) {
        return { pathname, routeType: 'dynamic' };
    }

    // If the pathname is a RSS feed (/.../rss.xml), we rewrite it to ~gitbook/rss/:pathname
    const rssMatch = pathname.match(RSS_PATH_REGEX);
    if (rssMatch) {
        return {
            pathname: `~gitbook/rss/${encodePagePath(rssMatch[2])}`,
            routeType: 'static',
            events: [
                {
                    type: 'rss_request',
                    location: eventLocation,
                },
            ],
        };
    }

    // We skip encoding for paginated llms-full.txt pages (i.e. llms-full.txt/100)
    if (pathname.match(LLMS_FULL_PATH_REGEX)) {
        return {
            pathname,
            routeType: 'static',
            events: [
                {
                    type: 'llms_request',
                    llmsVariant: SiteInsightsLLMSVariant.Full,
                    location: {
                        siteSection: siteURLData.siteSection,
                        displayContext: SiteInsightsDisplayContext.Server,
                    },
                },
            ],
        };
    }

    // The llms.txt of a page lists the pages under it (llms.txt at the space root is handled below).
    const pageLLMsMatch = pathname.match(PAGE_LLMS_PATH_REGEX);
    if (pageLLMsMatch) {
        return {
            pathname: `~gitbook/llms/${encodePagePath(pageLLMsMatch[1])}`,
            routeType: 'static',
            events: [
                {
                    type: 'llms_request',
                    llmsVariant: SiteInsightsLLMSVariant.Standard,
                    location: eventLocation,
                },
            ],
        };
    }

    // If the pathname is an embedded page
    const embedPage = pathname.match(EMBED_PAGE_PATH_REGEX);
    if (embedPage) {
        return {
            pathname: `~gitbook/embed/page/${encodeUpdatesPagePath(embedPage[1], request)}`,
        };
    }

    if (Object.hasOwn(PATH_ALIASES, pathname)) {
        pathname = PATH_ALIASES[pathname]!;
    }
    switch (pathname) {
        case '~gitbook/embed':
        case '~gitbook/embed/assistant':
        case '~gitbook/embed/search':
        case '~gitbook/icon':
            return { pathname };
        // LLMs.txt, sitemap, sitemap-pages and robots.txt are always static
        // as they only depend on the site structure / pages.
        case 'llms.txt':
        case 'llms-full.txt':
            return {
                pathname,
                routeType: 'static',
                events: [
                    {
                        type: 'llms_request',
                        llmsVariant:
                            pathname === 'llms.txt'
                                ? SiteInsightsLLMSVariant.Standard
                                : SiteInsightsLLMSVariant.Full,
                        location: {
                            displayContext: SiteInsightsDisplayContext.Server,
                        },
                    },
                ],
            };
        case 'sitemap.xml':
        case 'sitemap-pages.xml':
        case 'robots.txt':
        case '~gitbook/embed/script.js':
        case '~gitbook/embed/demo':
        case '~gitbook/site-index':
        case '~gitbook/opensearch.xml':
            // LLMs.txt, sitemap, sitemap-pages and robots.txt are always static
            // as they only depend on the site structure / pages.
            return { pathname, routeType: 'static' };
        case '~gitbook/mcp':
        case '~gitbook/mcp/auth':
        case MCP_SERVER_CARD_PATH:
        case AI_CATALOG_PATH:
        case '~gitbook/pdf':
        case '~gitbook/search':
        case '~gitbook/auth/login':
        case '~gitbook/auth/logout':
            // PDF, search and auth routes are always dynamic as they depend on the request.
            return { pathname, routeType: 'dynamic' };
        default: {
            // If the pathname is a markdown file or the request is ing markdown,
            // we rewrite it to ~gitbook/markdown/:pathname
            const aiAgentDetection = isAIAgent(request);
            // Using heuristic detection incorrectly detects some legitimate bot requests as AI agents (e.g. Slackbot)
            // We don't want to serve markdown for these requests as it can cause issues like breaking slack unfurling.
            const isAiAgent = aiAgentDetection.detected && aiAgentDetection.method !== 'heuristic';
            const shouldServeMarkdown = isAiAgent || acceptsMarkdown(request);
            if (pathname.match(MARKDOWN_PATH_REGEX) || shouldServeMarkdown) {
                const pagePathWithoutMD = pathname.replace(MARKDOWN_PATH_REGEX, '');
                const searchParams = new URL(request.url).searchParams;
                const ask = searchParams.get('ask');
                // Optional end goal the calling agent is trying to accomplish, used to steer the answer.
                // It is encoded as a second path segment (the route is statically rendered, so it can't
                // read query params at runtime — the question is path-encoded for the same reason).
                const goal = searchParams.get('goal');
                // Validated: this is user input going into insights.
                const markdownSource = Object.values(SiteInsightsMarkdownSource).find(
                    (source) => source === searchParams.get('markdownSource')
                );
                return {
                    pathname:
                        typeof ask === 'string'
                            ? `~gitbook/markdown-ask/${encodeURIComponent(ask)}${
                                  typeof goal === 'string' ? `/${encodeURIComponent(goal)}` : ''
                              }`
                            : `~gitbook/markdown/${encodePagePath(pagePathWithoutMD)}`,
                    routeType: 'static',
                    isPage: typeof ask !== 'string',
                    // Left undefined for non-agents to avoid splitting the static cache for them.
                    isAiAgent: isAiAgent || undefined,
                    askVisitorAgent:
                        typeof ask === 'string' ? getAskVisitorAgent(request.headers) : undefined,
                    // TODO: track pageId / spaceId when possible
                    // We don't do it at the moment as we can't easily extract it from the URL.
                    events: ask
                        ? [
                              {
                                  type: 'ask_question',
                                  query: ask,
                                  goal: typeof goal === 'string' ? goal : undefined,
                                  location: {
                                      displayContext: SiteInsightsDisplayContext.Server,
                                  },
                              },
                          ]
                        : [
                              {
                                  type: 'page_markdown_request',
                                  ...(markdownSource ? { markdownSource } : {}),
                                  location: {
                                      displayContext: SiteInsightsDisplayContext.Server,
                                  },
                              },
                          ],
                };
            }
            return { pathname: encodeUpdatesPagePath(pathname, request), isPage: true };
        }
    }
}

function encodeUpdatesPagePath(path: string | undefined, request: Request): string {
    const pathname = encodePagePath(path);
    const page = parseUpdatesPageParam(
        new URL(request.url).searchParams.get(UPDATES_PAGE_SEARCH_PARAM)
    );
    if (page !== null) {
        return `${pathname}/${page}`;
    }
    return pathname;
}

function encodePagePath(path: string | undefined): string {
    return encodeURIComponent(path || '/');
}

/**
 * Clone incoming request headers without any internal middleware-owned headers.
 */
function createSanitizedRequestHeaders(headers: Headers): Headers {
    const sanitized = new Headers(headers);
    for (const header of Object.values(MiddlewareHeaders)) {
        sanitized.delete(header);
    }
    // Routes get the site URL from the middleware headers, never from the proxy's input.
    sanitized.delete(GITBOOK_URL_HEADER);
    sanitized.delete(GITBOOK_URL_SIGNATURE_HEADER);
    return sanitized;
}

/**
 * Map a browser Origin matching this site's request or canonical origin to the instance origin, and any other Origin to `null`.
 */
function getForwardedOrigin(input: {
    request: NextRequest;
    mode: URLWithMode['mode'];
    siteRequestURL: URL;
    siteCanonicalURL: URL;
}): string | null {
    const { request, mode, siteRequestURL, siteCanonicalURL } = input;
    const origin = request.headers.get('origin');
    if (!origin) {
        return null;
    }

    let siteOrigins = [siteRequestURL.origin, siteCanonicalURL.origin];
    if (mode === 'url') {
        siteOrigins = [request.nextUrl.origin];
        const requestHost = request.headers.get('host');
        if (requestHost) {
            siteOrigins.push(`${request.nextUrl.protocol}//${requestHost}`);
        }
    }
    if (siteOrigins.includes(origin)) {
        return request.nextUrl.origin;
    }

    return 'null';
}

/**
 * Append all the query params from a URL to another URL.
 */
function appendQueryParams(url: URL, from: URLSearchParams) {
    for (const [key, value] of from.entries()) {
        url.searchParams.set(key, value);
    }

    return url;
}

/**
 * Write the cookies to a response.
 */
async function writeResponseCookies<R extends NextResponse>(
    response: R,
    cookiesToSet: ResponseCookies
): Promise<R> {
    const cookiesFn = await cookies();
    cookiesToSet.forEach((cookie) => {
        // response.cookies.set(cookie.name, cookie.value, cookie.options);
        // For some reason we have to use the cookies function instead of response.cookies.set
        // Without it, it breaks the ai assistant server actions (it thinks it is a static route).
        cookiesFn.set(cookie.name, cookie.value, cookie.options);
    });

    return response;
}

/**
 * Registrable domains where customer sites are hosted side-by-side on different
 * subdomains. For these, parent/sibling-subdomain CORS would let one customer site
 * read another, so only an exact hostname match is allowed.
 */
const SHARED_REGISTRABLE_DOMAINS = new Set(['gitbook.io']);

/**
 * Get the allowed CORS origin for a request to a site.
 *
 * For a site on a customer domain like `foo.example.com`, requests from
 * `example.com` or any `*.example.com` subdomain are allowed. Public-suffix-aware
 * (via `tldts`) so multi-label suffixes like `co.uk` are handled correctly. For
 * sites on a shared GitBook hosting domain (see {@link SHARED_REGISTRABLE_DOMAINS}),
 * only the exact hostname is allowed.
 */
function getAllowedCORSOrigin(request: NextRequest, siteCanonicalURL: URL): string | null {
    const origin = request.headers.get('origin');
    if (!origin) {
        return null;
    }

    let originURL: URL;
    try {
        originURL = new URL(origin);
    } catch {
        return null;
    }

    const siteHostname = siteCanonicalURL.hostname.toLowerCase();
    const originHostname = originURL.hostname.toLowerCase();

    // Exact match is always allowed.
    if (originHostname === siteHostname) {
        return origin;
    }

    // Compare on the registrable domain (eTLD+1) so multi-label public suffixes
    // like `co.uk` don't allow unrelated registrants to claim each other.
    const siteRegistrable = getDomain(siteHostname);
    const originRegistrable = getDomain(originHostname);
    if (!siteRegistrable || siteRegistrable !== originRegistrable) {
        return null;
    }

    // On shared hosting registrable domains, only exact-match (handled above) is allowed.
    if (SHARED_REGISTRABLE_DOMAINS.has(siteRegistrable)) {
        return null;
    }

    return origin;
}

function acceptsMarkdown(request: Request): boolean {
    const acceptHeader = request.headers.get('accept') || '';

    const negotiator = new Negotiator({ headers: { accept: acceptHeader } });
    const mediaTypes = negotiator.mediaTypes();

    // Media types are in order of preference, so we check if the client has markdown as one of its favorites,
    // but text/html and */* should take precedence.
    const markdownIndex = mediaTypes.findIndex(
        (type) => type === 'text/markdown' || type === 'text/x-markdown'
    );
    if (markdownIndex === -1) return false;

    const htmlIndex = mediaTypes.findIndex((type) => type === 'text/html' || type === '*/*');
    return htmlIndex === -1 || markdownIndex < htmlIndex;
}

function isPublishedContentRedirect(
    data: PublishedSiteContent | PublishedContentRedirect
): data is PublishedContentRedirect {
    return Object.hasOwn(data, 'redirect');
}

/**
 * The preview selected by the URL.
 */
function getPreviewedContent(
    content: PublishedSiteContent
): Pick<SiteURLData, 'revision' | 'changeRequest' | 'siteRevision' | 'siteChangeRequest'> {
    if (Object.hasOwn(content, 'revision') && 'revision' in content) {
        return { revision: content.revision };
    }
    if (Object.hasOwn(content, 'changeRequest') && 'changeRequest' in content) {
        return { changeRequest: content.changeRequest };
    }
    if (content.siteChangeRequest) {
        return { siteChangeRequest: content.siteChangeRequest };
    }
    if (Object.hasOwn(content, 'siteRevision') && 'siteRevision' in content) {
        return { siteRevision: content.siteRevision };
    }
    return {};
}
