const INTEGRATION_PATH_PREFIX = '/v1/integrations/';

/** Maximum serialized query string length (without leading `?`) that webframes may write. */
export const MAX_WEBFRAME_QUERY_LENGTH = 4096;

// Query params every webframe may set on `@webframe.navigate`: search/ask widget params (see `useSearch`).
const ALLOWED_NAVIGATE_QUERY_PARAMS = new Set(['q', 'ask', 'scope', 'section']);

// Auth, token, and GitBook-owned query params that webframes may never read or modify.
const RESERVED_QUERY_PARAMS = new Set([
    'jwt_token',
    'token',
    'access_token',
    'id_token',
    'code',
    'state',
    'location',
    'q',
    'ask',
    'scope',
    'section',
    'theme',
    'customization',
    'fallback',
    'page',
    'tag',
    'ads_preview',
    'displayagentinstructions',
    'markdownsource',
    'goal',
    '__proto__',
    'constructor',
    'prototype',
]);

const RESERVED_QUERY_PARAM_PREFIXES = ['visitor.', 'x-gitbook-', 'gitbook.'];

/**
 * Check whether a query parameter name is reserved and blocked from webframe read/write access.
 */
export function isReservedWebframeQueryParam(key: string): boolean {
    const normalized = key.trim().toLowerCase();
    if (!normalized) {
        return true;
    }

    if (RESERVED_QUERY_PARAMS.has(normalized)) {
        return true;
    }

    for (const prefix of RESERVED_QUERY_PARAM_PREFIXES) {
        if (normalized.startsWith(prefix)) {
            return true;
        }
    }

    return false;
}

/**
 * Extract the decoded integration name from a `/v1/integrations/<name>/...` pathname.
 */
export function extractIntegrationNameFromPath(pathname: string): string | null {
    if (!pathname.startsWith(INTEGRATION_PATH_PREFIX)) {
        return null;
    }

    const rest = pathname.slice(INTEGRATION_PATH_PREFIX.length);
    const slashIndex = rest.indexOf('/');
    if (slashIndex <= 0) {
        return null;
    }

    const rawSegment = rest.slice(0, slashIndex);
    let decoded: string;
    try {
        decoded = decodeURIComponent(rawSegment);
    } catch {
        return null;
    }

    if (!decoded || decoded === '.' || decoded === '..' || decoded.includes('/')) {
        return null;
    }

    return decoded;
}

/**
 * Check whether a webframe source URL is eligible for scoped capabilities
 * (`site:visitor:claims` or `site:url:query`): it must be served from an
 * allowed content origin under its own integration path.
 */
export function isAllowedScopedWebframeSource(
    sourceUrl: string,
    options: {
        allowedContentHosts: readonly string[];
        integrationName: string;
        allowInsecureHttp?: boolean;
    }
): boolean {
    if (options.allowedContentHosts.length === 0 || !options.integrationName) {
        return false;
    }

    if (!URL.canParse(sourceUrl)) {
        return false;
    }

    const url = new URL(sourceUrl);
    const isHttps = url.protocol === 'https:';
    const isAllowedHttp = options.allowInsecureHttp === true && url.protocol === 'http:';
    if (!isHttps && !isAllowedHttp) {
        return false;
    }

    const urlHost = url.host.toLowerCase();
    const matchesHost = options.allowedContentHosts.some((host) => host.toLowerCase() === urlHost);
    if (!matchesHost) {
        return false;
    }

    return extractIntegrationNameFromPath(url.pathname) === options.integrationName;
}

/**
 * Alias kept for query-source callers.
 */
export const isAllowedWebframeQuerySource = isAllowedScopedWebframeSource;

/**
 * Read non-reserved query parameters from a URL search string into a plain record.
 */
export function readWebframePageQuery(search: string): Record<string, string> {
    const params = new URLSearchParams(search);
    const query: Record<string, string> = {};

    for (const [key, value] of params.entries()) {
        if (isReservedWebframeQueryParam(key) || Object.hasOwn(query, key)) {
            continue;
        }
        query[key] = value;
    }

    return query;
}

/**
 * Merge a webframe query update into the current search string, preserving unrelated params,
 * skipping reserved keys, and enforcing the 4 KB cap. Returns `null` when nothing should be written.
 */
export function mergeWebframeQueryUpdate(
    currentSearch: string,
    updates: Record<string, string | null>
): string | null {
    const params = new URLSearchParams(currentSearch);
    const previousSerialized = params.toString();

    for (const [key, value] of Object.entries(updates)) {
        if (isReservedWebframeQueryParam(key)) {
            continue;
        }

        if (value === null || value === '') {
            params.delete(key);
        } else {
            params.set(key, value);
        }
    }

    const nextSerialized = params.toString();
    if (nextSerialized === previousSerialized) {
        return null;
    }

    if (
        nextSerialized.length > MAX_WEBFRAME_QUERY_LENGTH &&
        nextSerialized.length >= previousSerialized.length
    ) {
        return null;
    }

    return nextSerialized;
}

/**
 * Build the serialized query string (without leading `?`) for `@webframe.navigate`.
 * Always permits search/ask params, and permits non-reserved params when `canAccessUrlQuery` is true.
 */
export function buildWebframeNavigateQuery(
    query: Record<string, string> | undefined,
    canAccessUrlQuery: boolean
): string {
    if (!query) {
        return '';
    }

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (typeof value !== 'string') {
            continue;
        }

        if (ALLOWED_NAVIGATE_QUERY_PARAMS.has(key)) {
            params.set(key, value);
        } else if (canAccessUrlQuery && !isReservedWebframeQueryParam(key)) {
            params.set(key, value);
        }
    }

    const serialized = params.toString();
    if (!canAccessUrlQuery || serialized.length <= MAX_WEBFRAME_QUERY_LENGTH) {
        return serialized;
    }

    const fallbackParams = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (typeof value === 'string' && ALLOWED_NAVIGATE_QUERY_PARAMS.has(key)) {
            fallbackParams.set(key, value);
        }
    }
    return fallbackParams.toString();
}
