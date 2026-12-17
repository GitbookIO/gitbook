import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { RequestCookiesAdapter } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import * as nextHeaders from 'next/headers';
import { NextRequest } from 'next/server';

afterAll(() => mock.restore());

const realEnv = await import('@/lib/env');
mock.module('@/lib/env', () => ({ ...realEnv, GITBOOK_FILE_PROXY_SECRET: 'test-secret' }));

const { encryptFileProxyToken } = await import('@/lib/file-proxy');
const { serveProxiedFile } = await import('./file-proxy');
const { middleware } = await import('@/middleware');

const STORAGE_URL = 'https://files.example.com/o/file-1?alt=media&token=secret';
const TARGET = {
    siteId: 'site-1',
    siteSpaceId: 'site-space-1',
    spaceId: 'space-1',
    revisionId: 'rev-1',
    fileId: 'file-1',
};
const TOKEN = await encryptFileProxyToken(TARGET);
const SITE = { site: 'site-1', siteSpace: 'site-space-1', apiToken: 'content-token' };

let fileName: string;
let storageResponse: () => Response;
let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;

function requestPathname(input: Parameters<typeof fetch>[0]) {
    return new URL(input instanceof Request ? input.url : input.toString()).pathname;
}

function isAPIRequest(input: Parameters<typeof fetch>[0]) {
    return requestPathname(input).includes('/spaces/space-1/');
}

/**
 * Like the API: the site's content token can read the revision, but not a file by ID.
 */
function apiResponse(input: Parameters<typeof fetch>[0]) {
    if (!requestPathname(input).endsWith('/spaces/space-1/revisions/rev-1')) {
        return Response.json(
            { error: { code: 403, message: 'This operation is not available to content tokens' } },
            { status: 403 }
        );
    }
    return Response.json({
        object: 'revision',
        id: 'rev-1',
        files: [
            { id: 'file-0', name: 'other.pdf', downloadURL: 'https://files.example.com/o/file-0' },
            { id: 'file-1', name: fileName, downloadURL: STORAGE_URL },
        ],
    });
}

beforeEach(() => {
    fileName = 'Q3 report.pdf';
    storageResponse = () =>
        new Response('%PDF-1.7', {
            headers: {
                'content-type': 'application/pdf',
                'content-length': '8',
                etag: '"v1"',
                'content-disposition': 'inline; filename="file-1"',
                'set-cookie': 'storage=1',
            },
        });
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
        isAPIRequest(input) ? apiResponse(input) : storageResponse()
    );
});

afterEach(() => {
    fetchSpy.mockRestore();
});

function storageCall() {
    const call = fetchSpy.mock.calls.findLast(([input]) => !isAPIRequest(input));
    return { url: call?.[0], init: call?.[1], headers: new Headers(call?.[1]?.headers) };
}

async function serve(
    init: RequestInit & { token?: string; site?: Partial<typeof SITE> } = {}
): Promise<Response> {
    const { token = TOKEN, site, ...requestInit } = init;
    return serveProxiedFile(new Request('https://docs.example.com/file', requestInit), token, {
        ...SITE,
        ...site,
    });
}

describe('serveProxiedFile', () => {
    it('streams the file the API points to', async () => {
        const response = await serve();

        expect(response.status).toBe(200);
        expect(await response.text()).toBe('%PDF-1.7');
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        const api = new Headers(fetchSpy.mock.calls[0]?.[1]?.headers);
        expect(api.get('authorization')).toBe('Bearer content-token');
        expect(storageCall().url).toBe(STORAGE_URL);
        expect(response.headers.get('content-type')).toBe('application/pdf');
        expect(response.headers.get('etag')).toBe('"v1"');
        expect(response.headers.get('content-disposition')).toBe(
            "inline; filename*=UTF-8''Q3%20report.pdf"
        );
        expect(response.headers.get('cache-control')).toBe('private, no-cache');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('set-cookie')).toBeNull();
        expect(response.headers.get('content-security-policy')).toBe("frame-ancestors 'self'");
    });

    it.each([
        ['another site', { site: 'site-2' }],
        ['another site space', { siteSpace: 'site-space-2' }],
    ])('refuses a token issued for %s', async (_label, site) => {
        const response = await serve({ site });

        expect(response.status).toBe(404);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('refuses a token that is not ours', async () => {
        const response = await serve({ token: 'not-a-token' });

        expect(response.status).toBe(404);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('only serves reads', async () => {
        const response = await serve({ method: 'POST', body: 'x' });

        expect(response.status).toBe(405);
        expect(response.headers.get('allow')).toBe('GET, HEAD');
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('downloads files a browser could run, in a sandbox', async () => {
        storageResponse = () =>
            new Response('<script>alert(1)</script>', {
                headers: { 'content-type': 'text/html; charset=utf-8' },
            });
        const response = await serve();

        expect(response.headers.get('content-disposition')).toStartWith('attachment;');
        expect(response.headers.get('content-security-policy')).toBe(
            "sandbox; frame-ancestors 'self'"
        );
    });

    it.each(['audio/mpeg', 'image/png', 'video/mp4'])('shows %s in the browser', async (type) => {
        storageResponse = () => new Response('media', { headers: { 'content-type': type } });
        const response = await serve();

        expect(response.headers.get('content-type')).toBe(type);
        expect(response.headers.get('content-disposition')).toStartWith('inline;');
        expect(response.headers.get('content-security-policy')).toBe(
            "sandbox; frame-ancestors 'self'"
        );
    });

    it.each(['application/pdf;x=1, text/html', 'text/html;x="a,b"', 'pdf', null])(
        'downloads a file typed %p, which browsers could read as another type',
        async (type) => {
            storageResponse = () =>
                new Response('<script>alert(1)</script>', {
                    headers: type === null ? {} : { 'content-type': type },
                });
            const response = await serve();

            expect(response.headers.get('content-type')).toBe('application/octet-stream');
            expect(response.headers.get('content-disposition')).toStartWith('attachment;');
            expect(response.headers.get('content-security-policy')).toBe(
                "sandbox; frame-ancestors 'self'"
            );
        }
    );

    it('keeps the charset of text files, and only it', async () => {
        storageResponse = () =>
            new Response('été', {
                headers: { 'content-type': 'Text/Plain; Charset=UTF-8; x=1' },
            });
        const response = await serve();

        expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
        expect(response.headers.get('content-disposition')).toStartWith('inline;');
    });

    it('revalidates the file without changing how the browser shows it', async () => {
        storageResponse = () => new Response(null, { status: 304, headers: { etag: '"v1"' } });
        const response = await serve({ headers: { 'if-none-match': '"v1"' } });

        expect(response.status).toBe(304);
        expect(response.headers.get('etag')).toBe('"v1"');
        expect(response.headers.get('content-type')).toBeNull();
        expect(response.headers.get('content-disposition')).toBeNull();
        expect(response.headers.get('content-security-policy')).toBeNull();
    });

    it('forwards range and conditional requests, uncompressed', async () => {
        storageResponse = () =>
            new Response('PDF', {
                status: 206,
                headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-2/8' },
            });
        const response = await serve({
            headers: { range: 'bytes=0-2', 'if-none-match': '"v1"', cookie: 'session=1' },
        });

        const { headers } = storageCall();
        expect(headers.get('range')).toBe('bytes=0-2');
        expect(headers.get('if-none-match')).toBe('"v1"');
        expect(headers.get('accept-encoding')).toBe('identity');
        expect(headers.get('cookie')).toBeNull();
        expect(response.status).toBe(206);
        expect(response.headers.get('content-range')).toBe('bytes 0-2/8');
    });

    it('never follows a redirect of the storage', async () => {
        storageResponse = () =>
            new Response(null, { status: 302, headers: { location: 'https://example.com/' } });
        const response = await serve();

        expect(storageCall().init?.redirect).toBe('manual');
        expect(storageCall().init?.signal).toBeInstanceOf(AbortSignal);
        expect(response.status).toBe(502);
    });

    it('stops reading the storage when the visitor cancels', async () => {
        const visitor = new AbortController();
        await serve({ signal: visitor.signal });
        const signal = storageCall().init?.signal;

        expect(signal?.aborted).toBe(false);
        visitor.abort();
        expect(signal?.aborted).toBe(true);
    });

    it('hides upstream errors', async () => {
        storageResponse = () => new Response('AccessDenied: files.example.com', { status: 403 });
        const notFound = await serve();
        expect(notFound.status).toBe(404);
        expect(await notFound.text()).toBe('Not found');

        storageResponse = () => new Response('boom', { status: 500 });
        expect((await serve()).status).toBe(502);
    });

    it('answers not found for a revision the API no longer has', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({ error: { code: 404, message: 'Not found' } }, { status: 404 })
        );
        const response = await serve();

        expect(response.status).toBe(404);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('answers not found for a file the revision does not list', async () => {
        const token = await encryptFileProxyToken({ ...TARGET, fileId: 'file-2' });
        const response = await serve({ token });

        expect(response.status).toBe(404);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('logs why it failed to fetch the file', async () => {
        const errorSpy = spyOn(console, 'error').mockImplementation(() => {});
        try {
            fetchSpy.mockResolvedValueOnce(
                Response.json({ error: { code: 500, message: 'boom' } }, { status: 500 })
            );
            const response = await serve();

            expect(response.status).toBe(502);
            expect(errorSpy).toHaveBeenCalledTimes(1);
            expect(String(errorSpy.mock.calls[0]?.[0])).toContain('file-proxy');
        } finally {
            errorSpy.mockRestore();
        }
    });

    it('names the download even when its name is not well-formed', async () => {
        fileName = 'a\uD800.pdf';
        const response = await serve();

        expect(response.headers.get('content-disposition')).toBe(
            "inline; filename*=UTF-8''a%EF%BF%BD.pdf"
        );
    });
});

describe('file proxy middleware', () => {
    async function request(lookup: object) {
        const url = `https://docs.example.com/~gitbook/file/${TOKEN}/a.pdf`;
        fetchSpy.mockResolvedValueOnce(Response.json(lookup));

        const nextRequest = new NextRequest(url, {
            headers: { 'x-forwarded-host': 'docs.example.com' },
        });
        const cookiesSpy = spyOn(nextHeaders, 'cookies').mockResolvedValue(
            RequestCookiesAdapter.seal(nextRequest.cookies)
        );
        try {
            return await middleware(nextRequest);
        } finally {
            cookiesSpy.mockRestore();
        }
    }

    function siteContent(site: string) {
        return {
            site,
            siteSpace: 'site-space-1',
            space: 'space-1',
            organization: 'org',
            apiToken: 'content-token',
            pathname: `~gitbook/file/${TOKEN}/a.pdf`,
            basePath: '/',
            siteBasePath: '/',
            canonicalUrl: `https://docs.example.com/~gitbook/file/${TOKEN}/a.pdf`,
            complete: true,
        };
    }

    it('serves the file once the site lets the visitor in', async () => {
        const response = await request(siteContent('site-1'));

        expect(response.status).toBe(200);
        expect(await response.text()).toBe('%PDF-1.7');
        expect(fetchSpy).toHaveBeenCalledTimes(3);
        expect(storageCall().url).toBe(STORAGE_URL);
    });

    it('sends a visitor who is not signed in to the login page', async () => {
        const response = await request({
            redirect: 'https://auth.example.com/login',
            target: 'external',
        });

        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toBe('https://auth.example.com/login');
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('refuses a file of another site', async () => {
        const response = await request(siteContent('site-2'));

        expect(response.status).toBe(404);
        expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
});
