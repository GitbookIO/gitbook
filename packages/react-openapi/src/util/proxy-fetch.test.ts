import { afterEach, describe, expect, it } from 'bun:test';

import { PROXY_METHOD_HEADER, createProxyFetch } from './proxy-fetch';

describe('createProxyFetch', () => {
    const originalFetch = globalThis.fetch;
    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    const proxyUrl = 'https://proxy.example.com/proxy?token=abc';
    const send = async (url: string, method: string) => {
        const sent: Request[] = [];
        globalThis.fetch = (async (request: Request) => {
            sent.push(request);
            return new Response();
        }) as unknown as typeof fetch;
        await createProxyFetch(proxyUrl)?.(url, { method, body: '{}' });
        const [request] = sent;
        return [request?.method, request?.headers.get(PROXY_METHOD_HEADER), await request?.text()];
    };

    it('should name the methods the proxy cannot route in a header', async () => {
        const url = `${proxyUrl}&scalar_url=https%3A%2F%2Fapi.example.com`;
        expect(await send(url, 'QUERY')).toEqual(['POST', 'QUERY', '{}']);
        expect(await send(url, 'PATCH')).toEqual(['PATCH', null, '{}']);
    });

    it('should not change the requests sent without the proxy', async () => {
        expect(await send('https://api.example.com/pets', 'QUERY')).toEqual(['QUERY', null, '{}']);
        expect(createProxyFetch(undefined)).toBeUndefined();
    });
});
