import { describe, expect, it } from 'bun:test';

import { type RevisionFile, SiteVisibility } from '@gitbook/api';

import { fetchOpenAPIFilesystem, getLegacySpecPublicURL } from './fetch';
import type { OpenAPISchemasBlock } from './types';
import type { GitBookAnyContext } from '@/lib/context';

const file = { downloadURL: 'https://files.example.com/o/spec.yaml' } as RevisionFile;

function context(visibility: SiteVisibility) {
    return { site: { visibility } } as unknown as GitBookAnyContext;
}

describe('getLegacySpecPublicURL', () => {
    it('makes the URL of a spec opened through the site relative', () => {
        expect(
            getLegacySpecPublicURL(
                { href: 'https://docs.example.com/section/~gitbook/file/abc/spec.yaml', file },
                context(SiteVisibility.VisitorAuth)
            )
        ).toBe('/section/~gitbook/file/abc/spec.yaml');
    });

    it('keeps a URL that is already relative', () => {
        expect(
            getLegacySpecPublicURL(
                { href: '/section/~gitbook/file/abc/spec.yaml', file },
                context(SiteVisibility.ShareLink)
            )
        ).toBe('/section/~gitbook/file/abc/spec.yaml');
    });

    it('keeps the URL of a spec of a public site', () => {
        expect(
            getLegacySpecPublicURL({ href: file.downloadURL, file }, context(SiteVisibility.Public))
        ).toBe(file.downloadURL);
    });

    it('keeps the URL of a spec that is not a file', () => {
        const href = 'https://api.example.com/openapi.yaml';
        expect(getLegacySpecPublicURL({ href }, context(SiteVisibility.VisitorAuth))).toBe(href);
    });
});

describe('fetchOpenAPIFilesystem', () => {
    /** Fetch a block's spec, and return the token it was read with. */
    async function getSpecToken(meta: OpenAPISchemasBlock['meta']) {
        const tokens: string[] = [];
        const createDataFetcher = (apiToken: string) => ({
            withToken: (input: { apiToken: string }) => createDataFetcher(input.apiToken),
            getLatestOpenAPISpecVersionContent: async () => {
                tokens.push(apiToken);
                return {
                    data: { filesystem: [], urls: { source: 'https://example.com', public: null } },
                };
            },
        });
        const result = await fetchOpenAPIFilesystem({
            block: {
                object: 'block',
                type: 'openapi-schemas',
                isVoid: true,
                data: { ref: { kind: 'openapi', spec: 'petstore' }, schemas: [], grouped: false },
                meta,
            },
            context: {
                organizationId: 'org',
                dataFetcher: createDataFetcher('page-token'),
            } as unknown as GitBookAnyContext,
        });
        expect(result.filesystem).toEqual([]);
        return tokens;
    }

    it("reads the spec with the block's token", async () => {
        expect(await getSpecToken({ id: 'block', token: 'block-token' })).toEqual(['block-token']);
    });

    it("reads the spec with the page's token when the block has none", async () => {
        expect(await getSpecToken({ id: 'block' })).toEqual(['page-token']);
    });
});
