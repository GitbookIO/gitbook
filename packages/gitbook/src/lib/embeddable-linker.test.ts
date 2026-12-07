import { describe, expect, it } from 'bun:test';

import type { RevisionPageDocument } from '@gitbook/api';

import { getEmbeddableBaseURL, getEmbeddableLinker } from './embeddable-linker';
import { createLinker, linkerWithDirectPagePaths } from './links';

describe('getEmbeddableLinker', () => {
    it('supports direct page paths inside the embed namespace', () => {
        const root = createLinker({
            host: 'docs.company.com',
            spaceBasePath: '/api/js',
            siteBasePath: '/',
        });
        const linker = linkerWithDirectPagePaths(getEmbeddableLinker(root));
        const pages = [{ id: 'intro', type: 'document', path: 'introduction', pages: [] }] as [
            RevisionPageDocument,
        ];

        expect(linker.toPathForPage({ pages, page: pages[0] })).toBe(
            '/api/js/~gitbook/embed/page/introduction'
        );
    });
});

describe('getEmbeddableBaseURL', () => {
    it('keeps the embed on the site space it was opened on', () => {
        const site = createLinker({
            host: 'localhost',
            siteBasePath: '/url/docs.company.com/docs/',
            spaceBasePath: '/url/docs.company.com/docs/',
        });
        const variant = site.fork({ spaceBasePath: '/url/docs.company.com/docs/guides/de/' });

        expect(getEmbeddableBaseURL(getEmbeddableLinker(site))).toBe(
            '/url/docs.company.com/docs/~gitbook/embed'
        );
        expect(getEmbeddableBaseURL(linkerWithDirectPagePaths(getEmbeddableLinker(variant)))).toBe(
            '/url/docs.company.com/docs/guides/de/~gitbook/embed'
        );
    });
});
