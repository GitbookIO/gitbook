import { isProxyRequest, isProxyRootRequest } from '../proxy';
import { DataFetcherError, getExposableError } from './errors';

/**
 * For a given GitBook URL, return the URL to resolve with the API.
 * Returns `null` for the root proxy URLs, which can never resolve to a site.
 */
export function getURLLookup(input: URL): string | null {
    const url = normalizeURL(input);
    return isProxyRootRequest(url) ? null : url.toString();
}

const TRAILING_SLASH_REDIRECT_CACHE_CONTROL = 'private, max-age=86400';

/**
 * Normalize the URL in a request before the lookup. Returns an error response if it is invalid,
 * or a redirect to the normalized URL if it can be built from the request URL.
 * In `url` mode the redirect stays on the origin of `requestURL`: the host is only known to be a site
 * after the lookup.
 */
export function normalizeRequestURL(
    url: URL,
    options: { mode: 'url' | 'url-host'; method: string; requestURL: URL }
): Response | { isNormalized: boolean } {
    const { mode, method, requestURL } = options;
    let normalizedURL: URL;
    try {
        normalizedURL = normalizeURL(url);
    } catch (error) {
        const sanitized = getExposableError(error);
        return new Response(sanitized.message, { status: sanitized.code });
    }

    const isNormalized = normalizedURL.toString() === url.toString();
    // A proxied site's public URL is only known after the lookup, which redirects to the canonical URL.
    if (!isNormalized && !(mode !== 'url' && isProxyRequest(url))) {
        const location = mode === 'url' ? getURLModeURL(normalizedURL, requestURL) : normalizedURL;
        const normalizedMethod = method.toUpperCase();
        if (
            (normalizedMethod === 'GET' || normalizedMethod === 'HEAD') &&
            !isProxyRequest(url) &&
            isTrailingSlashOnly(url, normalizedURL)
        ) {
            // Bound cache lifetime so a permanent redirect stays reversible and cannot trap a proxy in a loop.
            let cacheControl = TRAILING_SLASH_REDIRECT_CACHE_CONTROL;
            if (url.search) {
                cacheControl = 'private, no-store';
            }
            return new Response(null, {
                status: 308,
                headers: {
                    location: location.toString(),
                    'cache-control': cacheControl,
                },
            });
        }

        return Response.redirect(location.toString(), 302);
    }

    return { isNormalized };
}

/**
 * Get the `/url/:url` version of a site URL, on the origin of the request.
 */
export function getURLModeURL(url: URL, requestURL: URL): URL {
    return new URL(`/url/${url.host}${url.pathname}${url.search}`, requestURL);
}

function isTrailingSlashOnly(url: URL, normalizedURL: URL): boolean {
    if (url.pathname.length <= 1 || !url.pathname.endsWith('/')) {
        return false;
    }

    const withoutTrailingSlash = new URL(url);
    withoutTrailingSlash.pathname = url.pathname.slice(0, -1);
    return withoutTrailingSlash.toString() === normalizedURL.toString();
}

/**
 * Normalize a URL to remove duplicate slashes and trailing slashes
 * and decode the pathname to its canonical encoding.
 */
export function normalizeURL(url: URL) {
    const result = new URL(url);

    // Reject excessively long paths up-front to bound per-request work.
    if (url.pathname.length > 2048) {
        throw new DataFetcherError('URL path is too long.', 400);
    }

    result.pathname = url.pathname.replace(/\/{2,}/g, '/').replace(/\/$/, '');
    return decodeURLPath(result);
}

/**
 * Decode the url path component, we redirect URLs with encoded path components
 * so that we don't end up with multiple URLs for the same content (especially important because of caching).
 * If after decoding the path contains invalid characters, we throw an error.
 * We limit the number of decoding passes to 2 to prevent DoS attacks via deeply-nested
 * percent-encoding. Legitimate URLs are at most singly encoded; double-encoding covers
 * any reasonable proxy behaviour.
 */
function decodeURLPath(url: URL): URL {
    let current = url;

    for (let i = 0; i < 2; i++) {
        const decoded = new URL(current);
        decoded.pathname = current.pathname
            .split('/')
            .map((segment) => {
                let result: string;
                try {
                    result = decodeURIComponent(segment);
                } catch {
                    throw new DataFetcherError(`URL path is malformed: ${url.pathname}`, 400);
                }
                // TODO: We should reenable this at one point, we just need to be more careful with what's allowed or not.
                // if (containsInvalidURLCharacters(result)) {
                //     throw new DataFetcherError(
                //         `URL path contains invalid characters: ${url.pathname}`,
                //         400
                //     );
                // }
                return result;
            })
            .join('/');

        if (decoded.pathname === current.pathname) {
            // Path is stable: the URL parser has re-encoded the decoded characters
            // back to their percent-encoded form (e.g. space → %20). This is the
            // canonical representation — decoding is complete.
            return decoded;
        }

        current = normalizeURL(decoded);

        if (!current.pathname.includes('%')) {
            // No remaining encoded characters – decoding is complete.
            return current;
        }
    }

    // Still has encoded characters after the maximum number of decoding passes.
    throw new DataFetcherError(`URL path is malformed: ${url.pathname}`, 400);
}

/**
 * Strip the search params from a URL
 */
export function stripURLSearch(url: URL): URL {
    const stripped = new URL(url.toString());
    stripped.search = '';
    return stripped;
}
