import { describe, expect, it, mock } from 'bun:test';

import type { RevisionPageDocument } from '@gitbook/api';

import type { GitBookSiteContext } from '@/lib/context';

mock.module('server-only', () => ({}));

const { resolveAgentFeedbackPage } = await import('./server');
const { createLinker } = await import('@/lib/links');

const homePage = {
    id: 'page-1',
    title: 'Introduction',
    kind: 'sheet',
    type: 'document',
    path: 'readme',
    slug: 'readme',
    pages: [],
} as RevisionPageDocument;

const targetPage = {
    ...homePage,
    id: 'page-2',
    title: 'Quickstart',
    path: 'getting-started/quickstart',
    slug: 'quickstart',
} as RevisionPageDocument;

function createContext(): GitBookSiteContext {
    const siteSpace = {
        id: 'site-space-1',
        default: true,
        space: { id: 'space-1', revision: 'revision-1' },
        urls: { published: 'https://docs.example.com/' },
    };
    const linker = createLinker({
        host: 'docs.example.com',
        siteBasePath: '/',
        spaceBasePath: '/',
    });

    return {
        organizationId: 'org-1',
        site: { id: 'site-1' },
        siteSpace,
        space: { id: 'space-1', revision: 'revision-1', organization: 'org-1' },
        revisionId: 'revision-1',
        revision: { pages: [homePage, targetPage] },
        structure: { type: 'siteSpaces', structure: [siteSpace] },
        siteSpaces: [siteSpace],
        linker,
        siteLinker: linker,
        dataFetcher: {
            getSpace: async () => ({
                data: { id: 'space-1', revision: 'revision-1', organization: 'org-1' },
            }),
            getRevision: async () => ({ data: { pages: [homePage, targetPage] } }),
            getSiteRedirectBySource: async ({ source }: { source: string }) => {
                if (source === '/old') {
                    return {
                        data: {
                            target: 'https://docs.example.com/getting-started/quickstart',
                            redirect: null,
                        },
                    };
                }
                return { error: { code: 404, message: 'Not found' } };
            },
            getRevisionPageByPath: async () => ({
                error: { code: 404, message: 'Not found' },
            }),
        },
    } as unknown as GitBookSiteContext;
}

describe('resolveAgentFeedbackPage', () => {
    it('keeps the site root URL for the first document instead of appending its slug', async () => {
        const resolved = await resolveAgentFeedbackPage(
            createContext(),
            'https://docs.example.com/'
        );

        expect(resolved).toEqual({
            url: 'https://docs.example.com',
            title: 'Introduction',
            spaceId: 'space-1',
            pageId: 'page-1',
            revisionId: 'revision-1',
        });
    });

    it('returns the canonical site URL when an input URL has an external host or query string', async () => {
        const resolved = await resolveAgentFeedbackPage(
            createContext(),
            'https://other.example.org/getting-started/quickstart?pad=123#frag'
        );

        expect(resolved).toEqual({
            url: 'https://docs.example.com/getting-started/quickstart',
            title: 'Quickstart',
            spaceId: 'space-1',
            pageId: 'page-2',
            revisionId: 'revision-1',
        });
    });

    it('returns the canonical target URL after following a site redirect', async () => {
        const resolved = await resolveAgentFeedbackPage(
            createContext(),
            'https://docs.example.com/old'
        );

        expect(resolved).toEqual({
            url: 'https://docs.example.com/getting-started/quickstart',
            title: 'Quickstart',
            spaceId: 'space-1',
            pageId: 'page-2',
            revisionId: 'revision-1',
        });
    });
});
