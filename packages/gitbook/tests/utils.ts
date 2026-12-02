import { GitBookAPI } from '@gitbook/api';

const VERCEL_PROTECTION_BYPASS_HEADER = 'x-vercel-protection-bypass';
const MAX_REDIRECTS = 20;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Headers that let automation through Vercel Deployment Protection. Empty unless the secret is set
 * and the URL is on the deployment under test, so the secret never reaches another origin.
 */
export function getVercelProtectionBypassHeaders(url: string | URL): Record<string, string> {
    const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    const baseUrl = process.env.BASE_URL;
    if (!secret || !baseUrl) {
        return {};
    }

    if (new URL(url).origin !== new URL(baseUrl).origin) {
        return {};
    }

    return { [VERCEL_PROTECTION_BYPASS_HEADER]: secret };
}

/**
 * Wrap a fetch implementation to send the Vercel protection bypass header to the deployment under
 * test. Redirects are followed one hop at a time, because fetch keeps custom headers when it
 * follows a redirect to another origin.
 */
export function withVercelProtectionBypass(baseFetch: typeof fetch): typeof fetch {
    return (input: RequestInfo | URL, init?: RequestInit) =>
        fetchWithBypass(baseFetch, new Request(input, init), 0);
}

/**
 * Get the base URL of the deployment to test.
 */
function getBaseURL() {
    const baseUrl = process.env.BASE_URL;
    if (!baseUrl) {
        throw new Error('BASE_URL is not set');
    }

    return baseUrl;
}

/**
 * Get the site base URL of the deployment to test.
 */
function getSiteBaseURL() {
    const siteBaseUrl = process.env.SITE_BASE_URL;
    if (!siteBaseUrl) {
        return getBaseURL();
    }

    return siteBaseUrl;
}

/**
 * Get the URL to load for a site
 */
export function getContentTestURL(input: string): string {
    const url = new URL(getSiteBaseURL());
    const contentUrl = new URL(input);

    url.pathname = `${url.pathname.replace(/\/$/, '')}/${contentUrl.host}${contentUrl.pathname}`;
    url.search = contentUrl.search;

    return url.toString();
}

/**
 * Get the URL to load on the deployment being tested.
 */
export function getTestURL(urlRest: string): string {
    const url = new URL(urlRest, getBaseURL());
    return url.toString();
}

/**
 * Get the upstream GitBook preview URL for a preview route.
 */
export function getGitBookPreviewURL(urlRest: string): string {
    const url = new URL(urlRest, 'https://sites.gitbook.com/preview/');
    return url.href.replace(`${url.protocol}//`, '');
}

/**
 * Get an API token for a site by its URL.
 */
export async function getSiteAPIToken(url: string) {
    const api = new GitBookAPI({
        endpoint: 'https://api.gitbook.com/cache',
    });
    const { data } = await api.urls.resolvePublishedContentByUrl({
        url,
    });

    if ('redirect' in data) {
        throw new Error(`Invalid site URL, it resulted in a redirect: ${data.redirect}`);
    }

    return data;
}

async function fetchWithBypass(
    baseFetch: typeof fetch,
    request: Request,
    redirectCount: number
): Promise<Response> {
    const bypassHeaders = getVercelProtectionBypassHeaders(request.url);
    if (Object.keys(bypassHeaders).length === 0) {
        return baseFetch(request);
    }

    const headers = new Headers(request.headers);
    for (const [name, value] of Object.entries(bypassHeaders)) {
        headers.set(name, value);
    }

    if (request.redirect !== 'follow') {
        return baseFetch(new Request(request, { headers }));
    }

    const replay = request.clone();
    const response = await baseFetch(new Request(request, { headers, redirect: 'manual' }));
    const location = response.headers.get('location');
    if (!REDIRECT_STATUSES.has(response.status) || !location) {
        return response;
    }

    if (redirectCount >= MAX_REDIRECTS) {
        throw new TypeError(`Too many redirects fetching ${request.url}`);
    }

    const nextURL = new URL(location, request.url);
    const nextHeaders = new Headers(replay.headers);
    if (nextURL.origin !== new URL(request.url).origin) {
        nextHeaders.delete('authorization');
        nextHeaders.delete('cookie');
        nextHeaders.delete('proxy-authorization');
    }
    let method = replay.method;
    if (
        (response.status === 303 && method !== 'HEAD') ||
        ((response.status === 301 || response.status === 302) && method === 'POST')
    ) {
        method = 'GET';
        nextHeaders.delete('content-type');
        nextHeaders.delete('content-length');
        nextHeaders.delete('content-encoding');
        nextHeaders.delete('content-language');
        nextHeaders.delete('content-location');
    }

    let body: ArrayBuffer | undefined;
    if (method !== 'GET' && method !== 'HEAD') {
        body = await replay.arrayBuffer();
    }

    return fetchWithBypass(
        baseFetch,
        new Request(nextURL, { method, headers: nextHeaders, body, signal: replay.signal }),
        redirectCount + 1
    );
}
