import { decryptFileProxyToken } from '@/lib/file-proxy';

const FORWARDED_REQUEST_HEADERS = ['range', 'if-range', 'if-none-match', 'if-modified-since'];
const FORWARDED_RESPONSE_HEADERS = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
];
const SERVED_STATUSES = new Set([200, 206, 304, 416]);

/**
 * Types a browser can display without running anything. Others are downloaded.
 */
const INLINE_CONTENT_TYPES = new Set([
    'application/json',
    'application/pdf',
    'text/csv',
    'text/markdown',
    'text/plain',
]);

/**
 * Serve a file of a site that isn't public without exposing its storage URL.
 * The middleware has already checked that the visitor can access the site.
 */
export async function serveProxiedFile(
    request: Request,
    input: { siteId: string; token: string }
): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, {
            status: 405,
            headers: { allow: 'GET, HEAD', 'cache-control': 'private, no-store' },
        });
    }

    const file = await decryptFileProxyToken(input.token);
    // A token opens a file only on the site it was rendered on.
    if (!file || file.siteId !== input.siteId) {
        return textResponse('Not found', 404);
    }

    let upstream: Response;
    try {
        upstream = await fetch(file.url, {
            method: request.method,
            headers: pickHeaders(request.headers, FORWARDED_REQUEST_HEADERS),
        });
    } catch {
        return textResponse('Failed to fetch file', 502);
    }

    if (!SERVED_STATUSES.has(upstream.status)) {
        await upstream.body?.cancel();
        return upstream.status === 403 || upstream.status === 404
            ? textResponse('Not found', 404)
            : textResponse('Failed to fetch file', 502);
    }

    const responseHeaders = pickHeaders(upstream.headers, FORWARDED_RESPONSE_HEADERS);
    // Every request goes through the site's authentication: never serve it from a shared cache.
    responseHeaders.set('cache-control', 'private, no-cache');
    responseHeaders.set('x-content-type-options', 'nosniff');
    // The body is decoded by fetch, so the upstream length no longer matches.
    if (upstream.headers.has('content-encoding')) {
        responseHeaders.delete('content-length');
    }

    const contentType =
        upstream.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? '';
    const disposition = INLINE_CONTENT_TYPES.has(contentType) ? 'inline' : 'attachment';
    responseHeaders.set(
        'content-disposition',
        `${disposition}; filename*=UTF-8''${encodeRFC5987(file.name)}`
    );
    // The file is served on the site's origin: never let it run scripts there.
    // PDFs are spared as some browsers won't display them in a sandbox.
    if (contentType !== 'application/pdf') {
        responseHeaders.set('content-security-policy', 'sandbox');
    }

    return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
    });
}

function pickHeaders(from: Headers, names: string[]): Headers {
    const headers = new Headers();
    for (const name of names) {
        const value = from.get(name);
        if (value !== null) {
            headers.set(name, value);
        }
    }
    return headers;
}

function textResponse(body: string, status: number) {
    return new Response(body, {
        status,
        headers: { 'content-type': 'text/plain', 'cache-control': 'private, no-store' },
    });
}

function encodeRFC5987(value: string): string {
    return encodeURIComponent(value).replace(
        /['()*]/g,
        (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
    );
}
