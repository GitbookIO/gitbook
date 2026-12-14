import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { RequestCookiesAdapter } from 'next/dist/server/web/spec-extension/adapters/request-cookies';
import * as nextHeaders from 'next/headers';
import { NextRequest } from 'next/server';

afterAll(() => mock.restore());

const realEnv = await import('@/lib/env');
mock.module('@/lib/env', () => ({ ...realEnv, GITBOOK_SECRET: 'test-secret' }));

const { encryptFileProxyToken } = await import('@/lib/file-proxy');
const { serveProxiedFile } = await import('./file-proxy');
const { middleware } = await import('@/middleware');

const STORAGE_URL = 'https://files.example.com/o/file-1?alt=media&token=secret';
const TOKEN = await encryptFileProxyToken({ siteId: 'site-1', url: STORAGE_URL, name: 'a.pdf' });

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>;

beforeEach(() => {
    fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
        async () =>
            new Response('%PDF-1.7', {
                headers: {
                    'content-type': 'application/pdf',
                    'content-length': '8',
                    etag: '"v1"',
                    'content-disposition': 'inline; filename="file-1"',
                    'set-cookie': 'storage=1',
                },
            })
    );
});

afterEach(() => {
    fetchSpy.mockRestore();
});

async function serve(
    init: RequestInit & { siteId?: string; token?: string; name?: string } = {}
): Promise<Response> {
    const { siteId = 'site-1', name = 'Q3 report.pdf', token: tokenInit, ...requestInit } = init;
    const token =
        tokenInit ?? (await encryptFileProxyToken({ siteId: 'site-1', url: STORAGE_URL, name }));
    return serveProxiedFile(new Request('https://docs.example.com/file', requestInit), {
        siteId,
        token,
    });
}

describe('serveProxiedFile', () => {
    it('streams the file from its storage URL', async () => {
        const response = await serve();

        expect(response.status).toBe(200);
        expect(await response.text()).toBe('%PDF-1.7');
        expect(fetchSpy).toHaveBeenCalledTimes(1);
        expect(fetchSpy.mock.calls[0]?.[0]).toBe(STORAGE_URL);
        expect(response.headers.get('content-type')).toBe('application/pdf');
        expect(response.headers.get('etag')).toBe('"v1"');
        expect(response.headers.get('content-disposition')).toBe(
            "inline; filename*=UTF-8''Q3%20report.pdf"
        );
        expect(response.headers.get('cache-control')).toBe('private, no-cache');
        expect(response.headers.get('x-content-type-options')).toBe('nosniff');
        expect(response.headers.get('set-cookie')).toBeNull();
    });

    it('refuses a token issued for another site', async () => {
        const response = await serve({ siteId: 'site-2' });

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
        fetchSpy.mockResolvedValueOnce(
            new Response('<script>alert(1)</script>', {
                headers: { 'content-type': 'text/html; charset=utf-8' },
            })
        );
        const response = await serve({ name: 'page.html' });

        expect(response.headers.get('content-disposition')).toStartWith('attachment;');
        expect(response.headers.get('content-security-policy')).toBe('sandbox');
    });

    it('forwards range and conditional requests', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('PDF', {
                status: 206,
                headers: { 'content-type': 'application/pdf', 'content-range': 'bytes 0-2/8' },
            })
        );
        const response = await serve({
            headers: { range: 'bytes=0-2', 'if-none-match': '"v1"', cookie: 'session=1' },
        });

        const headers = new Headers(fetchSpy.mock.calls[0]?.[1]?.headers);
        expect(headers.get('range')).toBe('bytes=0-2');
        expect(headers.get('if-none-match')).toBe('"v1"');
        expect(headers.get('cookie')).toBeNull();
        expect(response.status).toBe(206);
        expect(response.headers.get('content-range')).toBe('bytes 0-2/8');
    });

    it('hides upstream errors', async () => {
        fetchSpy.mockResolvedValueOnce(
            new Response('AccessDenied: files.example.com', { status: 403 })
        );
        const notFound = await serve();
        expect(notFound.status).toBe(404);
        expect(await notFound.text()).toBe('Not found');

        fetchSpy.mockResolvedValueOnce(new Response('boom', { status: 500 }));
        expect((await serve()).status).toBe(502);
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
            siteSpace: 'variant',
            space: 'space',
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
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(fetchSpy.mock.calls[1]?.[0]).toBe(STORAGE_URL);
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
