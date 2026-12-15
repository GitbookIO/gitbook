import { GitBookAPIError, type PublishedSiteContent, type RevisionFile } from '@gitbook/api';

import { apiClient } from '@/lib/data';
import { type FileProxyTarget, decryptFileProxyToken } from '@/lib/file-proxy';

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
const UPSTREAM_TIMEOUT_MS = 10_000;

/**
 * Types a browser can display or play without running anything. Others are downloaded.
 */
const INLINE_CONTENT_TYPES = new Set([
    'application/json',
    'application/pdf',
    'text/csv',
    'text/markdown',
    'text/plain',
]);
const INLINE_CONTENT_TYPE_PREFIXES = ['audio/', 'video/'];

/**
 * Serve a file of a site that isn't public without exposing its storage URL.
 * The middleware has already checked that the visitor can access the site space.
 */
export async function serveProxiedFile(
    request: Request,
    token: string,
    siteURLData: Pick<PublishedSiteContent, 'site' | 'siteSpace' | 'apiToken'>
): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, {
            status: 405,
            headers: { allow: 'GET, HEAD', 'cache-control': 'private, no-store' },
        });
    }

    const target = await decryptFileProxyToken(token);
    // A token opens a file only on the site space it was rendered on, so the visitor needs
    // access to that site space, the way they would to read the page linking to it.
    if (
        !target ||
        target.siteId !== siteURLData.site ||
        target.siteSpaceId !== siteURLData.siteSpace
    ) {
        return textResponse('Not found', 404);
    }

    let fetched: { file: RevisionFile; upstream: Response };
    try {
        fetched = await fetchFile(request, target, siteURLData.apiToken);
    } catch (error) {
        return error instanceof GitBookAPIError && error.code === 404
            ? textResponse('Not found', 404)
            : textResponse('Failed to fetch file', 502);
    }
    const { file, upstream } = fetched;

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
    const disposition = isInlineContentType(contentType) ? 'inline' : 'attachment';
    responseHeaders.set(
        'content-disposition',
        `${disposition}; filename*=UTF-8''${encodeRFC5987(file.name.toWellFormed())}`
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

/**
 * Read the file from the API with the site's token, then request it from its storage.
 */
async function fetchFile(
    request: Request,
    target: FileProxyTarget,
    apiToken: string
): Promise<{ file: RevisionFile; upstream: Response }> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
        const { data: file } = await apiClient({ apiToken }).spaces.getFileInRevisionById(
            target.spaceId,
            target.revisionId,
            target.fileId,
            { metadata: false },
            { signal: controller.signal }
        );

        const headers = pickHeaders(request.headers, FORWARDED_REQUEST_HEADERS);
        // A compressed body would no longer match the range it answers.
        headers.set('accept-encoding', 'identity');
        const upstream = await fetch(file.downloadURL, {
            method: request.method,
            headers,
            // Serve only what the storage answers, never a URL it redirects to.
            redirect: 'manual',
            signal: controller.signal,
        });
        return { file, upstream };
    } finally {
        // The timeout bounds the wait for headers: the body then streams for as long as it takes.
        clearTimeout(timeout);
    }
}

function isInlineContentType(contentType: string): boolean {
    return (
        INLINE_CONTENT_TYPES.has(contentType) ||
        INLINE_CONTENT_TYPE_PREFIXES.some((prefix) => contentType.startsWith(prefix))
    );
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
