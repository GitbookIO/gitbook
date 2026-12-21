import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToReadableStream } from 'react-dom/server';

import type { OpenAPIContext } from './context';
import { getOrCreateStoreByKey } from './getOrCreateStoreByKey';
import { OpenAPICodeSample, getSecurityHeaders } from './OpenAPICodeSample';
import { translations } from './translations';
import type { OpenAPIOperationData } from './types';
import { getServersStateKey } from './util/server';

describe('getSecurityHeaders', () => {
    it('should handle custom HTTP scheme with x-gitbook-prefix', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'customScheme',
                {
                    type: 'apiKey',
                    in: 'header',
                    name: 'Authorization',
                    'x-gitbook-prefix': 'CustomScheme',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ customScheme: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'CustomScheme YOUR_API_KEY',
        });
    });

    it('should use x-gitbook-prefix with x-gitbook-token-placeholder together', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'customAuth',
                {
                    type: 'apiKey',
                    in: 'header',
                    name: 'Authorization',
                    'x-gitbook-prefix': 'Token',
                    'x-gitbook-token-placeholder': 'MY_CUSTOM_TOKEN',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ customAuth: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'Token MY_CUSTOM_TOKEN',
        });
    });

    it('should use default placeholder for basic auth', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'basicAuth',
                {
                    type: 'http',
                    scheme: 'basic',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ basicAuth: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'Basic username:password',
        });
    });

    it('should use x-gitbook-token-placeholder for basic auth', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'basicAuth',
                {
                    type: 'http',
                    scheme: 'basic',
                    'x-gitbook-token-placeholder': 'admin:secret123',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ basicAuth: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'Basic admin:secret123',
        });
    });

    it('should use x-gitbook-token-placeholder for bearer auth', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'bearerAuth',
                {
                    type: 'http',
                    scheme: 'bearer',
                    'x-gitbook-token-placeholder': 'MY_CUSTOM_TOKEN',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ bearerAuth: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'Bearer MY_CUSTOM_TOKEN',
        });
    });

    it('should not use x-gitbook-prefix for http scheme', () => {
        const securities: OpenAPIOperationData['securities'] = [
            [
                'customAuth',
                {
                    type: 'http',
                    in: 'header',
                    name: 'Authorization',
                    scheme: 'bearer',
                    'x-gitbook-prefix': 'Token',
                },
            ],
        ];

        const result = getSecurityHeaders({
            securityRequirement: [{ customAuth: [] }],
            securities,
        });

        expect(result).toEqual({
            Authorization: 'Bearer YOUR_SECRET_TOKEN',
        });
    });
});

async function renderCodeSamples(servers: OpenAPIOperationData['servers']) {
    const captured = new Map<string, string>();
    const context: OpenAPIContext = {
        translation: translations.en,
        icons: {
            chevronDown: null,
            chevronRight: null,
            plus: null,
            copy: null,
            check: null,
            lock: null,
            mcp: null,
            hashtag: null,
        },
        specUrl: null,
        scalarRuntimeURL: '',
        renderCodeBlock: ({ code, syntax }) => {
            captured.set(syntax, code);
            return null;
        },
        renderHeading: () => null,
        renderDocument: () => null,
    };

    const data: OpenAPIOperationData = {
        path: '/payments',
        method: 'post',
        servers,
        operation: { responses: {} },
        securities: [],
    };

    const stream = await renderToReadableStream(
        createElement(OpenAPICodeSample, { data, context })
    );
    await new Response(stream).text();
    return captured;
}

describe('OpenAPICodeSample server selection', () => {
    it('uses the selected server for HTTP Host header, base path, and language samples', async () => {
        const servers: OpenAPIOperationData['servers'] = [
            { url: 'https://sandbox.example.com/v1', description: 'Sandbox' },
            { url: 'https://api.example.com/v2', description: 'Production' },
        ];
        const stateKey = getServersStateKey(servers);
        getOrCreateStoreByKey(stateKey, 'https://api.example.com/v2');

        const samples = await renderCodeSamples(servers);

        expect(samples.get('http')).toContain('POST /v2/payments HTTP/1.1');
        expect(samples.get('http')).toContain('Host: api.example.com');
        expect(samples.get('http')).not.toContain('sandbox.example.com');
        expect(samples.get('bash')).toContain('https://api.example.com/v2/payments');
        expect(samples.get('javascript')).toContain('https://api.example.com/v2/payments');
        expect(samples.get('python')).toContain('https://api.example.com/v2/payments');
        expect(samples.get('powershell')).toContain("-Uri 'https://api.example.com/v2/payments'");
    });

    it('adds or omits the HTTP Host header when switching between relative and absolute servers', async () => {
        const relativeFirst: OpenAPIOperationData['servers'] = [
            { url: '/api/v1' },
            { url: 'https://api.example.com/v2' },
        ];
        getOrCreateStoreByKey(getServersStateKey(relativeFirst), 'https://api.example.com/v2');

        const absoluteSamples = await renderCodeSamples(relativeFirst);
        expect(absoluteSamples.get('http')).toContain('POST /v2/payments HTTP/1.1');
        expect(absoluteSamples.get('http')).toContain('Host: api.example.com');

        const absoluteFirst: OpenAPIOperationData['servers'] = [
            { url: 'https://api.example.com/v2' },
            { url: '/api/v1' },
        ];
        getOrCreateStoreByKey(getServersStateKey(absoluteFirst), '/api/v1');

        const relativeSamples = await renderCodeSamples(absoluteFirst);
        expect(relativeSamples.get('http')).toContain('POST /api/v1/payments HTTP/1.1');
        expect(relativeSamples.get('http')).not.toContain('Host:');
    });

    it('keeps each spec server choice isolated in code samples', async () => {
        const firstSpec: OpenAPIOperationData['servers'] = [
            { url: 'https://first.example.com' },
            { url: 'https://shared.example.com' },
        ];
        const secondSpec: OpenAPIOperationData['servers'] = [
            { url: 'https://second.example.com' },
            { url: 'https://shared.example.com' },
        ];
        getOrCreateStoreByKey(getServersStateKey(firstSpec), 'https://shared.example.com');

        const samples = await renderCodeSamples(secondSpec);
        expect(samples.get('http')).toContain('Host: second.example.com');
        expect(samples.get('http')).not.toContain('shared.example.com');
    });

    it('preserves authority and strips trailing slashes across server URL shapes', async () => {
        const overlappingHost: OpenAPIOperationData['servers'] = [
            { url: 'https://sandbox.example.com/v1' },
            { url: 'https://api.example.com/api' },
        ];
        getOrCreateStoreByKey(getServersStateKey(overlappingHost), 'https://api.example.com/api');

        const overlappingSamples = await renderCodeSamples(overlappingHost);
        expect(overlappingSamples.get('http')).toContain('POST /api/payments HTTP/1.1');
        expect(overlappingSamples.get('http')).toContain('Host: api.example.com');
        expect(overlappingSamples.get('bash')).toContain('https://api.example.com/api/payments');

        const trailingSlashPort: OpenAPIOperationData['servers'] = [
            { url: 'https://sandbox.example.com/v1' },
            { url: 'https://staging.example.com:8443/v2/' },
        ];
        getOrCreateStoreByKey(
            getServersStateKey(trailingSlashPort),
            'https://staging.example.com:8443/v2'
        );

        const portSamples = await renderCodeSamples(trailingSlashPort);
        expect(portSamples.get('http')).toContain('POST /v2/payments HTTP/1.1');
        expect(portSamples.get('http')).toContain('Host: staging.example.com:8443\n');
        expect(portSamples.get('bash')).toContain('https://staging.example.com:8443/v2/payments');
        expect(portSamples.get('bash')).not.toContain('//v2/payments');

        const relativeTrailingSlash: OpenAPIOperationData['servers'] = [
            { url: 'https://sandbox.example.com/v1' },
            { url: '/v2/' },
        ];
        getOrCreateStoreByKey(getServersStateKey(relativeTrailingSlash), '/v2');

        const relativeSamples = await renderCodeSamples(relativeTrailingSlash);
        expect(relativeSamples.get('http')).toContain('POST /v2/payments HTTP/1.1');
        expect(relativeSamples.get('http')).not.toContain('Host:');
        expect(relativeSamples.get('javascript')).toContain("fetch('/v2/payments'");
    });

    it('resolves prefill placeholders for the selected server without duplicating its base path', async () => {
        const servers: OpenAPIOperationData['servers'] = [
            { url: 'https://default.example.com/v1' },
            {
                url: 'https://staging.example.com/{version}',
                variables: {
                    version: {
                        default: 'v2',
                        'x-gitbook-prefill': '{{ user.version }}',
                    },
                },
            },
        ];
        getOrCreateStoreByKey(getServersStateKey(servers), 'https://staging.example.com/v2');

        const samples = await renderCodeSamples(servers);
        expect(samples.get('http')).toContain('POST /v2/payments HTTP/1.1');
        expect(samples.get('bash')).toContain(
            "$$__X-GITBOOK-PREFILL[(`https://staging.example.com/${(user.version ?? 'v2')}`) ?? 'https://staging.example.com/v2']__$$/payments"
        );
        expect(samples.get('bash')).not.toContain('__$$/v2/payments');
        expect(samples.get('powershell')).toContain(
            "-Uri '$$__X-GITBOOK-PREFILL[(`https://staging.example.com/${(user.version ?? 'v2')}`) ?? 'https://staging.example.com/v2']__$$/payments'"
        );
    });
});
