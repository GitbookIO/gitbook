import { GitBookAPIError, type PublishedSiteContent, type RevisionFile } from '@gitbook/api';

import { apiClient, getRevisionFile } from '@/lib/data';
import { type FileProxyTarget, decryptFileProxyToken } from '@/lib/file-proxy';
import { getLogger } from '@/lib/logger';

const FORWARDED_REQUEST_HEADERS = ['range', 'if-range', 'if-none-match', 'if-modified-since'];
const FORWARDED_RESPONSE_HEADERS = [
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
const INLINE_CONTENT_TYPE_PREFIXES = ['audio/', 'image/', 'video/'];
const MIME_TYPE_REGEX = /^[\w!#$%&'*+.^`|~-]+\/[\w!#$%&'*+.^`|~-]+$/;
const CHARSET_REGEX = /^charset=[\w.:-]+$/;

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

    const logger = getLogger().subLogger('file-proxy', { labels: { siteId: target.siteId } });
    let fetched: Awaited<ReturnType<typeof fetchFile>>;
    try {
        fetched = await fetchFile(request, target, siteURLData.apiToken);
    } catch (error) {
        logger.error('failed to fetch the file', error);
        return textResponse('Failed to fetch file', 502);
    }
    if (!fetched) {
        return textResponse('Not found', 404);
    }
    const { file, upstream } = fetched;

    if (!SERVED_STATUSES.has(upstream.status)) {
        await upstream.body?.cancel();
        if (upstream.status === 403 || upstream.status === 404) {
            return textResponse('Not found', 404);
        }
        logger.error(`the storage answered ${upstream.status}`);
        return textResponse('Failed to fetch file', 502);
    }

    const responseHeaders = pickHeaders(upstream.headers, FORWARDED_RESPONSE_HEADERS);
    // Every request goes through the site's authentication: never serve it from a shared cache.
    responseHeaders.set('cache-control', 'private, no-cache');
    responseHeaders.set('x-content-type-options', 'nosniff');
    // The body is decoded by fetch, so the upstream length no longer matches.
    if (upstream.headers.has('content-encoding')) {
        responseHeaders.delete('content-length');
    }
    // Browsers merge these headers into the response they cached: never change how it's shown.
    if (upstream.status === 304) {
        return new Response(null, { status: 304, headers: responseHeaders });
    }

    const contentType = getContentType(upstream.headers.get('content-type'));
    responseHeaders.set('content-type', contentType.header);
    const disposition = isInlineContentType(contentType.type) ? 'inline' : 'attachment';
    responseHeaders.set(
        'content-disposition',
        `${disposition}; filename*=UTF-8''${encodeRFC5987(file.name.toWellFormed())}`
    );
    // The file is served on the site's origin: never let it run scripts there, or another site
    // frame it. PDFs aren't sandboxed as some browsers won't display them in a sandbox.
    responseHeaders.set(
        'content-security-policy',
        contentType.type === 'application/pdf'
            ? "frame-ancestors 'self'"
            : "sandbox; frame-ancestors 'self'"
    );

    return new Response(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
    });
}

/**
 * Read the file from its revision with the site's token, then request it from its storage.
 * Returns null when the revision or its file is gone.
 */
async function fetchFile(
    request: Request,
    target: FileProxyTarget,
    apiToken: string
): Promise<{ file: RevisionFile; upstream: Response } | null> {
    const controller = new AbortController();
    // Stop reading the storage when the visitor cancels, e.g. a download or a video seek.
    request.signal.addEventListener('abort', () => controller.abort(), { once: true });
    if (request.signal.aborted) {
        controller.abort();
    }
    const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
        // The site's token is a content token: the API refuses it a file by ID, but not the
        // revision the page was rendered from, which lists its files.
        const revision = await apiClient({ apiToken })
            .spaces.getRevisionById(
                target.spaceId,
                target.revisionId,
                { metadata: false },
                { signal: controller.signal }
            )
            .then(
                ({ data }) => data,
                (error) => {
                    if (error instanceof GitBookAPIError && error.code === 404) {
                        return null;
                    }
                    throw error;
                }
            );
        const file = revision && getRevisionFile({ revision, fileId: target.fileId });
        if (!file) {
            return null;
        }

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

/**
 * The type to serve the file as, rebuilt from the storage's so browsers read the one checked here.
 * A list of types is refused: browsers would read its last type, which could be HTML.
 */
function getContentType(header: string | null): { type: string; header: string } {
    const [essence = '', ...parameters] = header?.includes(',') ? [] : (header ?? '').split(';');
    const type = essence.trim().toLowerCase();
    if (!MIME_TYPE_REGEX.test(type)) {
        return { type: 'application/octet-stream', header: 'application/octet-stream' };
    }
    const charset = parameters
        .map((parameter) => parameter.trim().toLowerCase())
        .find((parameter) => CHARSET_REGEX.test(parameter));
    return { type, header: charset ? `${type}; ${charset}` : type };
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
