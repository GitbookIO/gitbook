/** Header holding the method of a proxied request, when the proxy can't be called with it. */
export const PROXY_METHOD_HEADER = 'x-gitbook-proxy-method';

const PROXY_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'];

/**
 * The proxy is a Next.js route, which can't answer methods such as `QUERY` or `COPY`:
 * these are sent as a `POST` that names the real method in a header.
 */
export function createProxyFetch(proxyUrl: string | undefined): typeof fetch | undefined {
    if (!proxyUrl) {
        return undefined;
    }

    const [proxyEndpoint] = proxyUrl.split('?');
    const proxyFetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const isProxied = request.url.startsWith(`${proxyEndpoint}?`);
        if (!isProxied || PROXY_METHODS.includes(request.method)) {
            return fetch(request);
        }
        const headers = new Headers(request.headers);
        headers.set(PROXY_METHOD_HEADER, request.method);
        return fetch(new Request(request, { method: 'POST', headers }));
    };
    return proxyFetch as typeof fetch;
}
