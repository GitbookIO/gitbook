import { describe, expect, it } from 'bun:test';

import { type RevisionFile, SiteVisibility } from '@gitbook/api';

import { getLegacySpecPublicURL } from './fetch';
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
