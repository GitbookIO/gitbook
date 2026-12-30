import { jwtDecode } from 'jwt-decode';
import type { headers as nextHeaders } from 'next/headers';

import type * as api from '@gitbook/api';

import { apiClient } from './data/api';
import { GITBOOK_DISABLE_INSIGHTS, GITBOOK_DISABLE_TRACKING } from './env';
import { getLogger } from './logger';
import { isEntityId } from './utils';

/**
 * Return true if events should be tracked on the site.
 * Can be called from the static context or the dynamic context.
 * In the static context, only an env variable is checked.
 * In the dynamic context, the request headers are checked - this allows the middleware
 * to disable tracking for preview requests.
 */
export function shouldTrackEvents(headers?: Awaited<ReturnType<typeof nextHeaders>>): boolean {
    if (GITBOOK_DISABLE_TRACKING) {
        return false;
    }

    if (headers?.get('x-gitbook-disable-tracking') === 'true') {
        return false;
    }

    return true;
}

/**
 * A server-side insight event input where session/location are optional.
 * Missing fields are filled with sensible defaults.
 */
export type ServerInsightsEventInput = api.SiteInsightsEvent extends infer E
    ? E extends api.SiteInsightsEventBase
        ? Omit<E, 'session' | 'location' | 'timestamp'> & {
              session?: Partial<api.SiteInsightsEventSession>;
              location?: Partial<api.SiteInsightsEventLocation>;
              timestamp?: string;
          }
        : never
    : never;

const defaultLocation: api.SiteInsightsEventLocation = {
    url: '',
    siteSection: null,
    siteSpace: null,
    siteShareKey: null,
    space: null,
    revision: null,
    page: null,
};

/**
 * Extract a full session object from a request.
 * Generates new sessionId/visitorId and extracts headers.
 */
function extractSessionFromRequest(
    request: Pick<Request, 'headers'>
): api.SiteInsightsEventSession {
    return {
        sessionId: crypto.randomUUID(),
        visitorId: crypto.randomUUID(),
        userAgent: request.headers.get('user-agent') ?? '',
        language: request.headers.get('accept-language')?.split(',')[0] ?? null,
        cookies: {},
        referrer: request.headers.get('referer') ?? null,
    };
}

/**
 * Track insight events server-side via the GitBook API.
 * Session info (userAgent, IDs) and location URL are automatically extracted from the request.
 * Event-level overrides take precedence.
 */
export async function trackServerInsightsEvents(args: {
    organizationId: string;
    siteId: string;
    events: ServerInsightsEventInput[];
    request: Pick<Request, 'headers' | 'url'>;
}) {
    const { organizationId, siteId, events, request } = args;
    const logger = getLogger().subLogger('tracking');
    logger.info(
        `Tracking ${args.events.length} events at ${request.url} for site ${args.siteId} (enabled=${!GITBOOK_DISABLE_TRACKING})`
    );

    if (GITBOOK_DISABLE_TRACKING || GITBOOK_DISABLE_INSIGHTS) {
        return;
    }

    const api = apiClient();
    const geolocation = extractGeolocation(request);
    const requestSession = extractSessionFromRequest(request);
    const locationURL = request.url;

    const fullEvents: api.SiteInsightsEvent[] = events.map((event) => ({
        ...event,
        session: { ...requestSession, ...event.session },
        location: { ...defaultLocation, url: locationURL, ...event.location },
        timestamp: event.timestamp ?? new Date().toISOString(),
    })) as api.SiteInsightsEvent[];

    const xForwardedFor = getXForwardedFor(request.headers);

    return await api.orgs.trackEventsInSiteById(
        organizationId,
        siteId,
        { events: fullEvents },
        {
            headers: {
                ...geolocation,
                // We just forward the x-forwarded-for header as is.
                ...(xForwardedFor ? { 'x-forwarded-for': xForwardedFor } : {}),
            },
        }
    );
}

// Browsers cap `keepalive` fetch bodies at 64 KiB, so real event batches always fit.
const MAX_ANALYTICS_BODY_BYTES = 64 * 1024;
// Browser events each repeat their session and location, so a full body holds fewer than this.
const MAX_ANALYTICS_EVENTS = 200;

// Registered JWT claims say nothing about the visitor, and `unsigned` holds the claims visitors set themselves.
const IGNORED_TOKEN_CLAIMS = new Set(['iat', 'exp', 'nbf', 'iss', 'aud', 'jti', 'ver', 'unsigned']);

// Standard OpenID Connect claims that identify a person: insights never store them.
const PERSONAL_CLAIMS = new Set([
    'sub',
    'name',
    'given_name',
    'family_name',
    'middle_name',
    'nickname',
    'preferred_username',
    'profile',
    'picture',
    'website',
    'email',
    'gender',
    'birthdate',
    'phone_number',
    'address',
]);

const EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function textResponse(body: string, status: number) {
    return new Response(body, { status, headers: { 'content-type': 'text/plain' } });
}

/**
 * Read a request body as text, or return null once it exceeds `maxBytes`.
 */
async function readBodyWithLimit(req: Request, maxBytes: number): Promise<string | null> {
    const declaredLength = Number(req.headers.get('content-length'));
    if (declaredLength > maxBytes) {
        return null;
    }
    if (!req.body) {
        return '';
    }

    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        total += value.byteLength;
        if (total > maxBytes) {
            await reader.cancel();
            return null;
        }
        chunks.push(value);
    }

    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return new TextDecoder().decode(bytes);
}

function parseEventsBody(text: string): api.SiteInsightsEvent[] | null {
    try {
        const body: unknown = JSON.parse(text);
        if (
            body &&
            typeof body === 'object' &&
            'events' in body &&
            Array.isArray(body.events) &&
            body.events.every((event) => event && typeof event === 'object')
        ) {
            return body.events as api.SiteInsightsEvent[];
        }
    } catch {}
    return null;
}

/**
 * Claims of the visitor's token that insights can store, or null when there are none to add.
 */
function getVisitorTokenClaims(token: string | undefined): Record<string, unknown> | null {
    if (!token) {
        return null;
    }
    try {
        const payload: unknown = jwtDecode(token);
        if (
            !isPlainObject(payload) ||
            (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now())
        ) {
            return null;
        }
        const claims = withoutPersonalClaims({ claims: payload, isRoot: true });
        return Object.keys(claims).length > 0 ? claims : null;
    } catch {
        return null;
    }
}

function withoutPersonalClaims(args: {
    claims: Record<string, unknown>;
    isRoot: boolean;
}): Record<string, unknown> {
    const { claims, isRoot } = args;
    // Insights store neither arrays nor email values.
    return Object.fromEntries(
        Object.entries(claims)
            .filter(
                ([key, value]) =>
                    !(isRoot && (IGNORED_TOKEN_CLAIMS.has(key) || PERSONAL_CLAIMS.has(key))) &&
                    !Array.isArray(value) &&
                    !(typeof value === 'string' && EMAIL_VALUE.test(value))
            )
            .map(([key, value]) => [
                key,
                isPlainObject(value)
                    ? withoutPersonalClaims({ claims: value, isRoot: false })
                    : value,
            ])
    );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Serve as a proxy to the analytics endpoint, forwarding the request body and required parameters.
 */
export async function serveProxyAnalyticsEvent(args: { request: Request; visitorToken?: string }) {
    const { request, visitorToken } = args;
    const requestURL = new URL(request.url);

    const org = requestURL.searchParams.get('o');
    const site = requestURL.searchParams.get('s');
    if (!org || !site) {
        return textResponse('Missing required query parameters: o (org) and s (site)', 400);
    }
    // o and s are interpolated into the API path, so anything beyond an ID could redirect the token-bearing request.
    if (!isEntityId(org) || !isEntityId(site)) {
        return textResponse('Invalid query parameters: o (org) and s (site)', 400);
    }

    const text = await readBodyWithLimit(request, MAX_ANALYTICS_BODY_BYTES);
    if (text === null) {
        return textResponse('Request body too large', 413);
    }
    const events = parseEventsBody(text);
    if (!events) {
        return textResponse('Invalid request body', 400);
    }
    if (events.length > MAX_ANALYTICS_EVENTS) {
        return textResponse('Too many events', 413);
    }

    // Here we should filter every event that is older than 5 minutes as the API will reject them anyway, we might as well do it here
    const filteredEvents = events.filter((event) => {
        const eventDate = event.timestamp ? new Date(event.timestamp) : Date.now();
        const now = new Date();
        const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
        return eventDate > fiveMinutesAgo;
    });

    if (filteredEvents.length === 0) {
        return textResponse('No valid events to process', 400);
    }

    // Visitor cookies are SameSite=None: a cross-site page could post here with another site's o and s.
    const tokenClaims =
        request.headers.get('sec-fetch-site') === 'same-origin'
            ? getVisitorTokenClaims(visitorToken)
            : null;

    // Never reflect the upstream response: it would serve API headers and errors on the site origin.
    try {
        const upstream = await trackServerInsightsEvents({
            organizationId: org,
            siteId: site,
            events: tokenClaims
                ? filteredEvents.map((event) => ({
                      ...event,
                      session: {
                          ...event.session,
                          // The page only carries the claims its adaptive conditions read.
                          visitorAuthClaims: {
                              ...event.session?.visitorAuthClaims,
                              ...tokenClaims,
                          },
                      },
                  }))
                : filteredEvents,
            request,
        });
        await upstream?.body?.cancel();
    } catch (error) {
        getLogger()
            .subLogger('tracking')
            .warn('Failed to forward analytics events', {
                organizationId: org,
                siteId: site,
                error: error instanceof Error ? error.message : String(error),
            });
        return new Response(null, { status: 502 });
    }
    return new Response(null, { status: 204 });
}

/**
 * Extract the real IP address of the client from the request headers, accounting for various proxies and CDNs.
 */
export function getXForwardedFor(headers: Headers): string | null {
    // We start first with the cloudflare headers
    if (headers.has('cf-connecting-ip')) {
        return headers.get('cf-connecting-ip');
    }

    // then we check the vercel one
    if (headers.has('x-real-ip')) {
        return headers.get('x-real-ip');
    }

    if (headers.has('x-forwarded-for')) {
        return headers.get('x-forwarded-for');
    }

    if (headers.has('x-vercel-forwarded-for')) {
        return headers.get('x-vercel-forwarded-for');
    }

    if (headers.has('x-vercel-proxied-for')) {
        return headers.get('x-vercel-proxied-for');
    }

    return null;
}

/**
 * Extract geolocation headers from a request (Vercel/OpenNext).
 */
function extractGeolocation(req: Pick<Request, 'headers'>): Record<string, string> {
    const country =
        req.headers.get('x-open-next-country') || req.headers.get('x-vercel-ip-country');
    const latitude =
        req.headers.get('x-open-next-latitude') || req.headers.get('x-vercel-ip-latitude');
    const longitude =
        req.headers.get('x-open-next-longitude') || req.headers.get('x-vercel-ip-longitude');
    const continent =
        req.headers.get('x-open-next-continent') || req.headers.get('x-vercel-ip-continent');

    return {
        ...(country ? { 'x-location-country': country } : {}),
        ...(latitude ? { 'x-location-latitude': latitude } : {}),
        ...(longitude ? { 'x-location-longitude': longitude } : {}),
        ...(continent ? { 'x-location-continent': continent } : {}),
    };
}
