import { describe, expect, it } from 'bun:test';
import rison from 'rison';

import { getSiteURLDataFromParams } from './utils';

function paramsFor(data: Record<string, string>) {
    return {
        mode: 'url',
        siteURL: 'docs.example.com',
        siteData: encodeURIComponent(rison.encode({ apiToken: 'token', ...data })),
    };
}

function expectNotFound(fn: () => unknown) {
    expect(fn).toThrow(expect.objectContaining({ digest: expect.stringContaining('404') }));
}

describe('getSiteURLDataFromParams', () => {
    it.each([
        '',
        '/',
        '/docs/',
        '/docs/v2/section/',
        '/docs/~/revisions/rev_1/',
        "/docs/it's-(new)/",
        '/docs/caf%C3%A9/',
        '/文档/',
    ])('accepts the base path %p', (path) => {
        const data = getSiteURLDataFromParams(paramsFor({ siteBasePath: path, basePath: path }));

        expect(data.siteBasePath).toBe(path);
        expect(data.basePath).toBe(path);
    });

    it.each([
        'x"></script><script>alert(1)//',
        '/docs/<img>',
        '/docs/>',
        '/docs/`',
        '/docs/a b/',
        '/docs\\x',
        '/docs/\n',
        '//evil.example/',
        'javascript:alert(1)',
    ])('rejects the base path %p', (path) => {
        expectNotFound(() => getSiteURLDataFromParams(paramsFor({ siteBasePath: path })));
        expectNotFound(() => getSiteURLDataFromParams(paramsFor({ basePath: path })));
    });
});
