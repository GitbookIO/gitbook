import { isAIAgent } from '@vercel/agent-readability';
import { type JwtPayload, jwtDecode } from 'jwt-decode';
import { type NextRequest, NextResponse } from 'next/server';
import hash from 'object-hash';

import type { SiteVisitorPayload } from '@gitbook/api';

import {
    MAX_CHUNKED_COOKIE_LENGTH,
    getChunkedCookieValue,
    getChunkedResponseCookies,
} from './chunked-cookies';
import { normalizeCountryCode, parseCountryChoice } from './countries';
import { withLeadingSlash, withTrailingSlash } from './paths';
import {
    VISITOR_COUNTRY_COOKIE,
    VISITOR_COUNTRY_COOKIE_MAX_AGE,
    VISITOR_COUNTRY_PARAM,
} from './visitor-country';
import {
    MAX_VISITOR_SELECT_CHOICES,
    MAX_VISITOR_SELECT_COOKIE_BYTES,
    MAX_VISITOR_SELECT_SLUG_LENGTH,
    VISITOR_SELECT_COOKIE,
    VISITOR_SELECT_COOKIE_MAX_AGE,
    VISITOR_SELECT_PARAM_PREFIX,
    isVisitorSelectKey,
} from './visitor-select';

const VISITOR_AUTH_PARAM = 'jwt_token';
const VISITOR_PARAM_PREFIX = 'visitor.';
export const VISITOR_TOKEN_COOKIE = 'gitbook-visitor-token';
const VISITOR_UNSIGNED_CLAIMS_PREFIX = 'gitbook-visitor-public';
const IS_SECURE = process.env.NODE_ENV === 'production';

/**
 * Typing for a cookie, matching the internal type of Next.js.
 */
export type ResponseCookie = {
    name: string;
    value: string;
    options?: Partial<{
        httpOnly: boolean;
        sameSite: boolean | 'lax' | 'strict' | 'none' | undefined;
        secure: boolean;
        maxAge: number;
        path: string;
        partitioned: boolean;
    }>;
};

export type ResponseCookies = ResponseCookie[];
export type RequestCookies = ResponseCookies;

/**
 * The contents of the visitor authentication cookie.
 */
type VisitorAuthCookieValue = {
    basePath: string;
    token: string;
};

type ClaimPrimitive =
    | string
    | number
    | boolean
    | null
    | undefined
    | { [key: string]: ClaimPrimitive }
    | ClaimPrimitive[];

/**
 * The result of a visitor data lookup that can include:
 *   - a visitor token (JWT)
 *   - a record of visitor public/unsigned claims (JSON object)
 *   - a session cookie response to persist any visitor query params across navigations.
 */
export type VisitorDataLookup = {
    visitorToken: VisitorTokenLookup;
    unsignedClaims: Record<string, ClaimPrimitive>;
    visitorParamsCookie: ResponseCookie | undefined;
};

/**
 * The result of a visitor token lookup.
 */
export type VisitorTokenLookup =
    | {
          /** A visitor token was found in the URL. */
          source: 'url';
          token: string;
      }
    | {
          /** A visitor auth token was found in a VA cookie */
          source: 'visitor-auth-cookie';
          basePath: string;
          token: string;
      }
    | {
          /** A visitor token (not auth) was found in a cookie. */
          source: 'gitbook-visitor-cookie';
          token: string;
      }
    | {
          /** A visitor token provided by an OAuth client for protected resource (e.g MCP client). */
          source: 'visitor-oauth-protected';
          token: string;
      }
    | {
          /** A visitor token used for revalidation purposes. This is coming from our backend and we don't want to redirect in this case */
          source: 'revalidation';
          token: string;
      }
    /** Not visitor token was found */
    | undefined;

/**
 * Get the type of visitor, i.e human or agent, accessing the published site.
 */
export function getVisitorType(request: {
    headers: Headers;
}): NonNullable<SiteVisitorPayload['type']> {
    const detection = isAIAgent(request);
    return detection.detected && detection.method !== 'heuristic' ? 'agent' : 'human';
}

/**
 * Get the ISO 3166-1 alpha-2 country code of the visitor from the geolocation headers,
 * or from `x-gitbook-country` when the request comes from the revalidation worker.
 */
export function getVisitorCountry(request: { headers: Headers }): string | undefined {
    // The revalidation worker forwards the original visitor country; only trust it from there.
    return normalizeCountryCode(
        (isRevalidationRequest(request.headers) && request.headers.get('x-gitbook-country')) ||
            request.headers.get('x-open-next-country') ||
            request.headers.get('x-vercel-ip-country')
    );
}

/**
 * Get the visitor data for the request potentially including:
 *   - a JWT token that may contain signed claims or can be used for VA authentication.
 *   - a record of the unsigned claims passed via a cookie or visitor.* params.
 *   - a session cookie response that is used to persist any visitor.* params that were passed via the site URL.
 */
export function getVisitorData({
    cookies,
    headers,
    url,
    selectChoices,
}: {
    cookies: RequestCookies;
    headers: Headers;
    url: URL | NextRequest['nextUrl'];
    /** Choices made through keyed `select` actions, see {@link getVisitorSelectData}. */
    selectChoices?: VisitorSelectChoices;
}): VisitorDataLookup {
    const visitorToken = getVisitorToken({ cookies, headers, url });
    const unsignedClaims = getVisitorUnsignedClaims({ cookies, url, selectChoices });
    const visitorParamsCookie = getResponseCookieForVisitorParams({
        visitorParamsClaims: unsignedClaims.fromVisitorParams,
        requestHeaders: headers,
    });

    return {
        visitorToken,
        unsignedClaims: unsignedClaims.all,
        visitorParamsCookie,
    };
}

/**
 * Check if the request is coming from our revalidation worker. Such requests carry the visitor
 * data they want to revalidate in the URL, so we must not redirect them to a normalized URL.
 */
export function isRevalidationRequest(headers: Headers): boolean {
    return headers.get('user-agent')?.toLowerCase() === 'gitbook-open-revalidation-worker';
}

export type VisitorLogoutRejectionReason =
    | 'non-navigation'
    | 'cross-origin-iframe'
    | 'non-document-destination';

/**
 * Return why a logout request should be refused, or `null` if it comes from a top-level
 * navigation, a same-origin frame, or a client without `Sec-Fetch-Dest`.
 */
export function getVisitorLogoutRejectionReason(
    requestHeaders: Headers
): VisitorLogoutRejectionReason | null {
    const mode = requestHeaders.get('sec-fetch-mode');
    if (mode !== null && mode !== 'navigate') {
        return 'non-navigation';
    }

    const dest = requestHeaders.get('sec-fetch-dest');
    if (dest === null || dest === 'document') {
        return null;
    }

    if (dest === 'iframe') {
        if (requestHeaders.get('sec-fetch-site') === 'same-origin') {
            return null;
        }
        return 'cross-origin-iframe';
    }

    return 'non-document-destination';
}

/**
 * The visitor's country, as sent to the API.
 */
export type VisitorCountryData = {
    /** Country sent to the API: the chosen one, otherwise the detected one. */
    country: string | undefined;
    /** Country the visitor chose in the country picker. */
    chosen: string | undefined;
    /** Choice passed in the URL, to persist once the site's base path is known. */
    choiceFromParam: { country: string | undefined } | undefined;
};

/**
 * Get the name of the country cookie for a site. Scoped to the site so that sites sharing a host
 * keep their own choice.
 */
export function getVisitorCountryCookieName(siteBasePath: string): string {
    return getPathScopedCookieName(
        VISITOR_COUNTRY_COOKIE,
        withTrailingSlash(withLeadingSlash(siteBasePath))
    );
}

/**
 * Get the visitor's country: the one chosen through the `gitbook.country` param or else the
 * country cookie, otherwise the detected one. An empty param clears the choice.
 */
export function getVisitorCountryData({
    cookies,
    headers,
    url,
}: {
    cookies: RequestCookies;
    headers: Headers;
    url: URL | NextRequest['nextUrl'];
}): VisitorCountryData {
    const detected = getVisitorCountry({ headers });

    // The revalidation worker pins the country it forwards.
    if (isRevalidationRequest(headers)) {
        return { country: detected, chosen: undefined, choiceFromParam: undefined };
    }

    const fromParam = url.searchParams.get(VISITOR_COUNTRY_PARAM);
    const chosenFromParam = parseCountryChoice(fromParam);
    // An invalid value is ignored rather than clearing a saved choice.
    if (fromParam !== null && (chosenFromParam || fromParam.trim() === '')) {
        return {
            country: chosenFromParam ?? detected,
            chosen: chosenFromParam,
            choiceFromParam: { country: chosenFromParam },
        };
    }

    // The site isn't resolved yet, so the most specific base path with a choice wins.
    let chosen: string | undefined;
    for (const basePath of getUrlBasePathCombinations(url)) {
        const name = getVisitorCountryCookieName(basePath);
        chosen = parseCountryChoice(cookies.find((cookie) => cookie.name === name)?.value);
        if (chosen) {
            break;
        }
    }
    return { country: chosen ?? detected, chosen, choiceFromParam: undefined };
}

/**
 * Cookie persisting, or clearing, the country chosen through the URL for a site.
 */
export function getVisitorCountryResponseCookie({
    siteBasePath,
    country,
    headers,
}: {
    siteBasePath: string;
    country: string | undefined;
    headers: Headers;
}): ResponseCookie {
    return {
        name: getVisitorCountryCookieName(siteBasePath),
        value: country ?? '',
        options: getPersistentVisitorCookieOptions(
            headers,
            country ? VISITOR_COUNTRY_COOKIE_MAX_AGE : 0
        ),
    };
}

/**
 * Handler for the visitor country middleware route, read by the country picker. Static routes are
 * shared across countries, so they can't render the visitor's countries themselves.
 */
export function serveVisitorCountryRequest(
    request: NextRequest,
    siteRequestURL: URL | NextRequest['nextUrl']
) {
    const { chosen } = getVisitorCountryData({
        cookies: request.cookies.getAll(),
        headers: request.headers,
        url: siteRequestURL,
    });
    return NextResponse.json(
        { detected: getVisitorCountry(request) ?? null, chosen: chosen ?? null },
        { headers: { 'cache-control': 'private, no-store' } }
    );
}

/**
 * Choices a visitor made through keyed `select` actions, by key. A null-prototype object: its keys
 * come from the request.
 */
export type VisitorSelectChoices = Record<string, string>;

/**
 * The visitor's keyed choices for a site.
 */
export type VisitorSelectData = {
    /** The saved choices, updated by any `gitbook.select.*` param of the request. */
    choices: VisitorSelectChoices;
    /** Choices to save once the site's base path is known, when the request changed them. */
    choicesToSave: VisitorSelectChoices | undefined;
};

/**
 * Get the name of the keyed choices cookie for a site. Scoped to the site so that sites sharing a
 * host keep their own choices.
 */
export function getVisitorSelectCookieName(siteBasePath: string): string {
    return getPathScopedCookieName(
        VISITOR_SELECT_COOKIE,
        withTrailingSlash(withLeadingSlash(siteBasePath))
    );
}

/**
 * Get the visitor's keyed choices: those saved in the site's cookie, updated by any
 * `gitbook.select.<key>=<slug>` param. An empty slug clears the key.
 */
export function getVisitorSelectData({
    cookies,
    headers,
    url,
}: {
    cookies: RequestCookies;
    headers: Headers;
    url: URL | NextRequest['nextUrl'];
}): VisitorSelectData {
    // The revalidation worker forwards the claims it revalidates as `visitor.*` params.
    if (isRevalidationRequest(headers)) {
        return { choices: Object.create(null), choicesToSave: undefined };
    }

    // The site isn't resolved yet, so the most specific base path with choices wins.
    let choices: VisitorSelectChoices = Object.create(null);
    for (const basePath of getUrlBasePathCombinations(url)) {
        const name = getVisitorSelectCookieName(basePath);
        const cookie = cookies.find((candidate) => candidate.name === name);
        if (cookie) {
            choices = parseVisitorSelectChoices(cookie.value);
            break;
        }
    }

    let changed = false;
    for (const [param, value] of url.searchParams.entries()) {
        if (!param.startsWith(VISITOR_SELECT_PARAM_PREFIX)) {
            continue;
        }
        const key = param.substring(VISITOR_SELECT_PARAM_PREFIX.length);
        const slug = value.trim();
        if (!isVisitorSelectKey(key) || slug.length > MAX_VISITOR_SELECT_SLUG_LENGTH) {
            continue;
        }
        // Re-inserted, so the most recent choice survives the cap below.
        delete choices[key];
        if (slug) {
            choices[key] = slug;
        }
        changed = true;
    }

    const kept = capVisitorSelectChoices(choices);
    return { choices: kept, choicesToSave: changed ? kept : undefined };
}

/**
 * Cookie saving, or clearing, a visitor's keyed choices for a site.
 */
export function getVisitorSelectResponseCookie({
    siteBasePath,
    choices,
    headers,
}: {
    siteBasePath: string;
    choices: VisitorSelectChoices;
    headers: Headers;
}): ResponseCookie {
    const hasChoices = Object.keys(choices).length > 0;
    return {
        name: getVisitorSelectCookieName(siteBasePath),
        value: hasChoices ? JSON.stringify(choices) : '',
        options: getPersistentVisitorCookieOptions(
            headers,
            hasChoices ? VISITOR_SELECT_COOKIE_MAX_AGE : 0
        ),
    };
}

/**
 * Get the visitor token for the request. This token can either be in the
 * query parameters or stored as a cookie.
 */
export function getVisitorToken({
    cookies,
    headers,
    url,
}: {
    cookies: RequestCookies;
    headers: Headers;
    url: URL | NextRequest['nextUrl'];
}): VisitorTokenLookup {
    const mcpVisitorToken = getVisitorTokenForOAuthProtectedResource({ url, headers });
    if (mcpVisitorToken) {
        return { source: 'visitor-oauth-protected', token: mcpVisitorToken };
    }

    const fromUrl = url.searchParams.get(VISITOR_AUTH_PARAM);

    // Allow the empty string to come through
    if (fromUrl !== null && fromUrl !== undefined) {
        if (isRevalidationRequest(headers)) {
            return { source: 'revalidation', token: fromUrl };
        }

        return { source: 'url', token: fromUrl };
    }

    return getVisitorTokenFromCookies({ cookies, url });
}

/**
 * Get the visitor token stored in the cookies, ignoring any token in the URL or headers.
 */
export function getVisitorTokenFromCookies({
    cookies,
    url,
}: {
    cookies: RequestCookies;
    url: URL | NextRequest['nextUrl'];
}): VisitorTokenLookup {
    const visitorAuthToken = getVisitorAuthTokenFromCookies(cookies, url);
    if (visitorAuthToken) {
        return { source: 'visitor-auth-cookie', ...visitorAuthToken };
    }

    const visitorCustomToken = getVisitorCustomTokenFromCookies(cookies);
    if (visitorCustomToken) {
        return { source: 'gitbook-visitor-cookie', token: visitorCustomToken };
    }
}

const RESERVED_CLAIM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Get the visitor unsigned/public claims for the request. They can either be in `visitor.` query
 * parameters or stored in special `gitbook-visitor-public-*` cookies.
 */
export function getVisitorUnsignedClaims(args: {
    cookies: RequestCookies;
    url: URL | NextRequest['nextUrl'];
    /** Keyed choices, overriding the cookies and overridden by the `visitor.*` params. */
    selectChoices?: VisitorSelectChoices;
}): {
    /**
     * The unsigned claims coming from both `gitbook-visitor-public` cookies and `visitor.*` query params.
     */
    all: Record<string, ClaimPrimitive>;
    /**
     * The unsigned claims from the `visitor.*` query params.
     */
    fromVisitorParams: Record<string, ClaimPrimitive>;
} {
    const { cookies, url, selectChoices } = args;
    const claims: Record<string, ClaimPrimitive> = {};
    const searchParamsClaims: Record<string, ClaimPrimitive> = {};

    for (const cookie of cookies) {
        if (cookie.name.startsWith(VISITOR_UNSIGNED_CLAIMS_PREFIX)) {
            try {
                const parsed: unknown = JSON.parse(cookie.value);
                if (isClaimPrimitiveObject(parsed)) {
                    for (const [key, value] of Object.entries(parsed)) {
                        if (isReservedClaimKey(key)) {
                            continue;
                        }
                        claims[key] = sanitizeClaimValue(value);
                    }
                }
            } catch {
                console.warn(`Invalid JSON in unsigned claim cookie "${cookie.name}"`);
            }
        }
    }

    for (const [key, slug] of Object.entries(selectChoices ?? {})) {
        claims[key] = slug;
    }

    for (const [key, value] of url.searchParams.entries()) {
        if (key.startsWith(VISITOR_PARAM_PREFIX)) {
            const claimPath = key.substring(VISITOR_PARAM_PREFIX.length);
            const claimValue = parseVisitorQueryParamValue(value);

            setVisitorClaimByPath(claims, claimPath, claimValue);
            setVisitorClaimByPath(searchParamsClaims, claimPath, claimValue);
        }
    }

    return { all: claims, fromVisitorParams: searchParamsClaims };
}

/**
 * Set the value of claims in a claims object at a specific path.
 */
function setVisitorClaimByPath(
    claims: Record<string, ClaimPrimitive>,
    keyPath: string,
    value: ClaimPrimitive
): void {
    const keys = keyPath.split('.');
    if (keys.some(isReservedClaimKey)) {
        return;
    }

    let current = claims;

    for (let index = 0; index < keys.length; index++) {
        const key = keys[index]!;

        if (index === keys.length - 1) {
            current[key] = value;
        } else {
            if (!Object.hasOwn(current, key) || !isClaimPrimitiveObject(current[key])) {
                current[key] = {};
            }

            current = current[key];
        }
    }
}

function isReservedClaimKey(key: string): boolean {
    return RESERVED_CLAIM_KEYS.has(key);
}

function isClaimPrimitiveObject(value: unknown): value is Record<string, ClaimPrimitive> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeClaimValue(value: unknown): ClaimPrimitive {
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeClaimValue(item));
    }

    if (isClaimPrimitiveObject(value)) {
        const sanitized: Record<string, ClaimPrimitive> = {};
        for (const [key, entry] of Object.entries(value)) {
            if (isReservedClaimKey(key)) {
                continue;
            }
            sanitized[key] = sanitizeClaimValue(entry);
        }
        return sanitized;
    }

    return value as ClaimPrimitive;
}

/**
 * Parse the value expected in a `visitor.` URL query parameter.
 */
function parseVisitorQueryParamValue(value: string): ClaimPrimitive {
    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    if (value === 'null') {
        return null;
    }

    if (value === 'undefined') {
        return undefined;
    }

    const num = Number(value);
    if (!Number.isNaN(num) && value.trim() !== '') {
        return num;
    }

    try {
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed === 'object' && parsed !== null) {
            return sanitizeClaimValue(parsed);
        }
    } catch {}

    return value;
}

/**
 * Returns to cookie response to use in order to persist visitor params that were passed to the URL.
 */
function getResponseCookieForVisitorParams({
    visitorParamsClaims,
    requestHeaders,
}: {
    visitorParamsClaims: Record<string, ClaimPrimitive>;
    requestHeaders: Headers;
}): ResponseCookie | undefined {
    if (Object.keys(visitorParamsClaims).length === 0) {
        return undefined;
    }

    return {
        name: VISITOR_UNSIGNED_CLAIMS_PREFIX,
        value: JSON.stringify(visitorParamsClaims),
        options: getVisitorCookieCrossSiteOptions(requestHeaders),
    };
}

/**
 * Attributes letting visitor cookies be stored inside a cross-site iframe (authenticated embeds).
 * `Partitioned` (CHIPS) is kept to iframes: Safari drops partitioned cookies after cross-site
 * redirect chains (WebKit 306194), which top-level login flows go through.
 */
function getVisitorCookieCrossSiteOptions(requestHeaders: Headers) {
    return {
        sameSite: IS_SECURE ? ('none' as const) : undefined,
        secure: IS_SECURE,
        partitioned: IS_SECURE && requestHeaders.get('sec-fetch-dest') === 'iframe',
    };
}

/**
 * Build the cookies persisting a visitor auth token that arrived in the URL.
 *
 * Only a token from URL is ever persisted into the VA cookie: a token read back from a VA cookie is already
 * stored and its expiry derives from the token itself, so rewriting it achieves nothing except
 * letting an in-flight request resurrect a cookie `~gitbook/auth/logout` has just deleted. A
 * custom `gitbook-visitor-token` cookie is owned by the customer's backend and is never copied,
 * to keep a single source of truth.
 */
export function getResponseCookiesForVisitorAuth({
    basePath,
    visitorTokenLookup,
    requestCookies = [],
    requestHeaders,
}: {
    basePath: string;
    visitorTokenLookup: Extract<VisitorTokenLookup, { source: 'url' }>;
    requestCookies?: RequestCookies;
    requestHeaders: Headers;
}): ResponseCookies {
    let decoded: JwtPayload;
    try {
        decoded = jwtDecode(visitorTokenLookup.token);
    } catch (error) {
        console.error('Error decoding visitor token', error);
        return [];
    }

    const name = getVisitorAuthCookieName(basePath);
    const value = getVisitorAuthCookieValue(basePath, visitorTokenLookup.token);
    const options = {
        httpOnly: true,
        ...getVisitorCookieCrossSiteOptions(requestHeaders),
        maxAge: getVisitorAuthCookieMaxAge(decoded),
    };

    // Chunk the cookie when the value exceeds the single-cookie size limit,
    // as browsers silently drop oversized Set-Cookie headers which causes
    // an infinite auth redirect loop.
    if (value.length > MAX_CHUNKED_COOKIE_LENGTH) {
        // Too large even for chunking: fall back to a single cookie (best effort).
        return [{ name, value, options }];
    }

    return getChunkedResponseCookies({
        cookies: requestCookies,
        cookieName: name,
        value,
        options,
    });
}

/**
 * Get the name of the visitor authentication cookie for a given base path.
 *
 * NOTE: The cookie names are unique per base path to avoid conflicts between
 * different content hosted on the same subdomain.
 */
export function getVisitorAuthCookieName(basePath: string): string {
    return getPathScopedCookieName(VISITOR_TOKEN_COOKIE, basePath);
}

/**
 * `Set-Cookie` values clearing the visitor authentication cookie. Browsers keep partitioned and
 * unpartitioned cookies apart, so both are cleared whenever `Partitioned` can be set.
 */
export function getVisitorAuthClearCookieHeaders(basePath: string): string[] {
    const header = `${getVisitorAuthCookieName(basePath)}=; Path=/; Max-Age=0${IS_SECURE ? '; Secure; SameSite=None' : ''}`;
    return IS_SECURE ? [`${header}; Partitioned`, header] : [header];
}

/**
 * Get the value of the visitor authentication cookie for a given base path and token.
 */
export function getVisitorAuthCookieValue(basePath: string, token: string): string {
    const value: VisitorAuthCookieValue = { basePath, token };
    return JSON.stringify(value);
}

/**
 * Normalize the URL by removing the visitor JWT token and visitor.* param from the query parameters (if present).
 */
export function normalizeVisitorURL(url: URL): URL {
    const withoutVisitorParamsURL = new URL(url);
    if (url.searchParams.has(VISITOR_AUTH_PARAM)) {
        withoutVisitorParamsURL.searchParams.delete(VISITOR_AUTH_PARAM);
    }
    if (url.searchParams.has(VISITOR_COUNTRY_PARAM)) {
        withoutVisitorParamsURL.searchParams.delete(VISITOR_COUNTRY_PARAM);
    }

    for (const [urlParam] of url.searchParams.entries()) {
        if (
            urlParam.startsWith(VISITOR_PARAM_PREFIX) ||
            urlParam.startsWith(VISITOR_SELECT_PARAM_PREFIX)
        ) {
            withoutVisitorParamsURL.searchParams.delete(urlParam);
        }
    }

    return withoutVisitorParamsURL;
}

/**
 * Get the name of a cookie to be scoped to a given path.
 * It is used to avoid conflict between used of similar cookies under a same domain.
 */
export function getPathScopedCookieName(prefix: string, path: string): string {
    return `${prefix}~${hash(path)}`;
}

/**
 * Get all possible basePaths for a given URL. This is used to find the visitor
 * authentication cookie token.
 * It returns the longest one first, and the shortest one last.
 */
function getUrlBasePathCombinations(url: URL | NextRequest['nextUrl']): string[] {
    const parts = url.pathname.split('/').filter(Boolean);
    const baseNames = ['/'];

    for (let index = 0; index < parts.length; index++) {
        baseNames.push(`/${parts.slice(0, index + 1).join('/')}/`);
        // For backwards compatibility, we also add the base path with the `/v/` prefix if it's not already there
        if (parts.length > 1 && index >= 1 && ![parts[0], parts[1]].includes('v')) {
            baseNames.push(`/${parts.slice(0, 1)}/v/${parts.slice(1, index + 1).join('/')}/`);
        }
    }

    return baseNames.reverse();
}

/**
 * Find the visitor authentication token from the request cookies. This is done by
 * checking all cookies for a matching "visitor authentication cookie" and returning the
 * best possible match for the current URL.
 */
function getVisitorAuthTokenFromCookies(
    cookies: RequestCookies,
    url: URL | NextRequest['nextUrl']
): VisitorAuthCookieValue | undefined {
    const urlBasePaths = getUrlBasePathCombinations(url);
    // Try to find a visitor authentication token for the current URL. The request
    // for the content could be hosted on a base path like `/foo/v/bar` or `/foo` or just `/`
    // We keep trying to find with each of these base paths until we find a token.
    for (const basePath of urlBasePaths) {
        const found = findVisitorAuthCookieForBasePath(cookies, basePath);
        if (found) {
            return found;
        }
    }

    // couldn't find any token for the current URL
    return undefined;
}

/**
 * Return a visitor token provided by a OAuth client for a protected resource (e.g MCP request).
 */
export function getVisitorTokenForOAuthProtectedResource(args: {
    url: URL | NextRequest['nextUrl'];
    headers: Headers;
}) {
    const { url, headers } = args;

    // Check first if it is included in the headers otherwise fallback to query param.
    const fromAuthHeader = headers.get('Authorization');
    const [authScheme, ...authParamsParts] = fromAuthHeader?.split(' ') || [];
    const authToken = authParamsParts.at(0)?.trim();

    return authScheme === 'Bearer' && authToken ? authToken : url.searchParams.get('access_token');
}

/**
 * Return the value of a custom visitor cookie that can be set by third party backends
 * when they authenticate their users off flow to relay information in the form of claims
 * about the visitor.
 *
 * The cookie should contain as value a JWT encoded token that contains the claims of the visitor.
 */
function getVisitorCustomTokenFromCookies(cookies: RequestCookies): string | undefined {
    const visitorCustomCookie = cookies.find((cookie) => cookie.name === VISITOR_TOKEN_COOKIE);
    return visitorCustomCookie ? visitorCustomCookie.value : undefined;
}

/**
 * Loop through all cookies and find the visitor authentication token for a given base path.
 */
function findVisitorAuthCookieForBasePath(
    cookies: RequestCookies,
    basePath: string
): VisitorAuthCookieValue | undefined {
    const cookieValue = getChunkedCookieValue(cookies, getVisitorAuthCookieName(basePath));
    if (cookieValue === undefined) {
        return undefined;
    }

    try {
        const value = JSON.parse(cookieValue) as VisitorAuthCookieValue;
        if (value.basePath === basePath) {
            return value;
        }
    } catch {
        // An unparsable cookie is treated as a missing token; the visitor re-authenticates.
    }

    return undefined;
}

/**
 * Get the max age to store a visitor auth token in a cookie.
 * We want to store the token for as long as it's valid, but at least 1 minute.
 * If an invalid token is passed to the API, the API will return a redirect to the auth flow.
 */
export function getVisitorAuthCookieMaxAge(decoded: JwtPayload): number {
    const defaultMaxAge = 7 * 24 * 60 * 60; // 7 days
    const minMaxAge = 60; // 1 min
    const exp = decoded.exp;

    if (typeof exp === 'number') {
        const now = Math.floor(new Date().getTime() / 1000);
        return Math.max(exp - now, minMaxAge);
    }

    return defaultMaxAge;
}

/**
 * Handler for the /~gitbook/visitor middleware route to expose visitor data.
 */
export function serveVisitorClaimsDataRequest(request: NextRequest, siteRequestURL: URL) {
    const cookies = request.cookies.getAll();
    const { visitorToken, unsignedClaims } = getVisitorData({
        cookies,
        headers: request.headers,
        url: siteRequestURL,
        selectChoices: getVisitorSelectData({
            cookies,
            headers: request.headers,
            url: siteRequestURL,
        }).choices,
    });

    if (!visitorToken && !Object.keys(unsignedClaims).length) {
        return NextResponse.json({ visitor: { claims: { unsigned: {} } } });
    }

    const visitorClaims = {
        visitor: {
            claims: {
                unsigned: unsignedClaims,
            },
        },
    };

    if (!visitorToken) {
        return NextResponse.json(visitorClaims);
    }

    try {
        const decodedJwtPayload = jwtDecode(visitorToken.token);
        return NextResponse.json({
            visitor: {
                claims: {
                    ...visitorClaims.visitor.claims,
                    ...decodedJwtPayload,
                },
            },
        });
    } catch (error) {
        console.warn('Error decoding visitor token', error);
    }

    return NextResponse.json(visitorClaims);
}

/**
 * Options of a cookie remembering a visitor's choice for a while.
 */
function getPersistentVisitorCookieOptions(
    headers: Headers,
    maxAge: number
): ResponseCookie['options'] {
    return {
        path: '/',
        // Inside an embed, a Lax cookie would be dropped as third-party.
        ...(headers.get('sec-fetch-dest') === 'iframe'
            ? getVisitorCookieCrossSiteOptions(headers)
            : { sameSite: 'lax' as const, secure: IS_SECURE }),
        maxAge,
    };
}

/**
 * Read saved keyed choices, keeping only well-formed ones: the cookie is visitor-controlled.
 */
function parseVisitorSelectChoices(value: string): VisitorSelectChoices {
    const choices: VisitorSelectChoices = Object.create(null);
    try {
        const parsed: unknown = JSON.parse(value);
        if (!isClaimPrimitiveObject(parsed)) {
            return choices;
        }
        for (const [key, slug] of Object.entries(parsed)) {
            if (
                isVisitorSelectKey(key) &&
                typeof slug === 'string' &&
                slug &&
                slug.length <= MAX_VISITOR_SELECT_SLUG_LENGTH
            ) {
                choices[key] = slug;
            }
        }
    } catch {
        // An unreadable cookie counts as no choices; the next choice saved replaces it.
    }
    return capVisitorSelectChoices(choices);
}

/**
 * Keep the most recent choices, the last-inserted keys, that fit in the cookie: at most
 * {@link MAX_VISITOR_SELECT_CHOICES}, within {@link MAX_VISITOR_SELECT_COOKIE_BYTES} once encoded.
 */
function capVisitorSelectChoices(choices: VisitorSelectChoices): VisitorSelectChoices {
    const entries = Object.entries(choices);
    let start = Math.max(0, entries.length - MAX_VISITOR_SELECT_CHOICES);
    // The cookie value is URL-encoded: a CJK character of a slug takes 9 bytes.
    while (
        start < entries.length &&
        encodeURIComponent(JSON.stringify(Object.fromEntries(entries.slice(start)))).length >
            MAX_VISITOR_SELECT_COOKIE_BYTES
    ) {
        start++;
    }
    if (start === 0) {
        return choices;
    }
    const kept: VisitorSelectChoices = Object.create(null);
    for (const [key, slug] of entries.slice(start)) {
        kept[key] = slug;
    }
    return kept;
}
