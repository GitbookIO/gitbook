import { afterEach, beforeEach, describe, expect, it, mock, spyOn } from 'bun:test';
import { NextRequest } from 'next/server';

import type {
    RevisionPage,
    RevisionPageDocument,
    SearchPageResult,
    SearchSpaceResult,
    SiteSpace,
} from '@gitbook/api';

import { orderSearchResultGroups } from './orderSearchResults';
import { POST } from './route';
import { createLinker } from '@/lib/links';
import * as middlewareLib from '@/lib/middleware';
import { transformSitePageResult } from '@/lib/search';
import * as serverActionsLib from '@/lib/server-actions';

const runwaySiteURL = 'https://docs.runway.team/';
const runwayAPIURL = 'https://api-docs.runway.team';

const linker = createLinker({
    protocol: 'https:',
    host: 'docs.runway.team',
    siteBasePath: '/',
    spaceBasePath: '/',
});

const revisionLinker = createLinker({
    protocol: 'https:',
    host: 'docs.runway.team',
    siteBasePath: '/handbook/',
    spaceBasePath: '/handbook/api/~/revisions/revision_preview/',
});

const spaceItem: SearchSpaceResult = {
    type: 'space',
    id: 'space_runway',
    title: 'Runway',
    score: 1,
    pages: [],
};

const siteSpace = {
    object: 'site-space',
    id: 'site_space_runway',
    path: '',
    space: {
        id: spaceItem.id,
        title: spaceItem.title,
        language: 'en',
    },
    title: spaceItem.title,
    draft: false,
    urls: {
        published: runwaySiteURL,
    },
} as SiteSpace;

function createPageResult(overrides: Partial<SearchPageResult> = {}): SearchPageResult {
    return {
        id: 'page_api_reference',
        title: 'API reference documentation',
        description: 'Synthetic search result',
        path: runwayAPIURL,
        score: 12,
        rank: 2,
        ancestors: [],
        urls: {
            app: 'https://app.gitbook.com/o/example/s/example',
        },
        ...overrides,
    };
}

function transformPage(pageItem: SearchPageResult, asEmbeddable = false) {
    return transformSitePageResult({
        asEmbeddable,
        linker,
        pageItem,
        spaceItem,
        siteSpace,
    })!;
}

function createRevisionPage(id: string, path: string): RevisionPageDocument {
    return {
        id,
        type: 'document',
        path,
        pages: [],
    } as RevisionPageDocument;
}

function createRevisionPages(pagePath: string): RevisionPage[] {
    return [
        createRevisionPage('page_home', 'home'),
        createRevisionPage('page_api_reference', pagePath),
    ];
}

function transformRevisionPage(pageItem: SearchPageResult, revisionPages: RevisionPage[]) {
    return transformSitePageResult({
        asEmbeddable: false,
        linker: revisionLinker,
        pageItem,
        spaceItem,
        siteSpace,
        revisionPages,
    });
}

describe('transformSitePageResult', () => {
    it.each([false, true])(
        'preserves the Runway external page destination when asEmbeddable is %s',
        (asEmbeddable) => {
            const result = transformPage(createPageResult(), asEmbeddable);

            expect(result.href).toBe(runwayAPIURL);
            expect(result.href.startsWith(runwaySiteURL)).toBe(false);
        }
    );

    it('preserves the complete external URL in embeddable mode', () => {
        const destination = `${runwayAPIURL}/reference?version=latest#authentication`;

        expect(transformPage(createPageResult({ path: destination }), true).href).toBe(destination);
    });

    it('keeps published search results on their published destination', () => {
        const result = transformPage(createPageResult({ path: 'guides/getting-started' }));

        expect(result.href).toBe('/guides/getting-started');
    });

    it('keeps a current-space page result inside the revision being previewed', () => {
        const result = transformRevisionPage(
            createPageResult({ path: 'guides/getting-started' }),
            createRevisionPages('guides/getting-started')
        );

        expect(result?.href).toBe(
            '/handbook/api/~/revisions/revision_preview/guides/getting-started'
        );
    });

    it('uses the current revision path when a page moved after the indexed revision', () => {
        const result = transformRevisionPage(
            createPageResult({ path: 'guides/getting-started' }),
            createRevisionPages('start/quickstart')
        );

        expect(result?.href).toBe('/handbook/api/~/revisions/revision_preview/start/quickstart');
    });

    it('keeps a section result and its anchor inside the current revision', () => {
        const result = transformRevisionPage(
            createPageResult({
                path: 'guides/getting-started',
                sections: [
                    {
                        id: 'section_authentication',
                        title: 'Authentication',
                        body: 'Synthetic section excerpt',
                        path: 'guides/getting-started#authentication',
                        score: 10,
                        resultType: 'section',
                        urls: {
                            app: 'https://app.gitbook.com/o/example/s/example',
                        },
                    },
                ],
            }),
            createRevisionPages('guides/getting-started')
        );

        expect(result?.bestSection?.href).toBe(
            '/handbook/api/~/revisions/revision_preview/guides/getting-started#authentication'
        );
    });

    it('falls back to the revision page root when a section anchor cannot be safely retained', () => {
        const result = transformRevisionPage(
            createPageResult({
                path: 'guides/getting-started',
                sections: [
                    {
                        id: 'section_authentication',
                        title: 'Authentication',
                        body: 'Synthetic section excerpt',
                        path: 'another-page#authentication',
                        score: 10,
                        resultType: 'section',
                        urls: {
                            app: 'https://app.gitbook.com/o/example/s/example',
                        },
                    },
                ],
            }),
            createRevisionPages('start/quickstart')
        );

        expect(result?.bestSection?.href).toBe(
            '/handbook/api/~/revisions/revision_preview/start/quickstart'
        );
    });

    it('excludes a main-index result that does not exist in the current revision', () => {
        const result = transformRevisionPage(createPageResult({ path: 'guides/getting-started' }), [
            createRevisionPage('page_home', 'home'),
        ]);

        expect(result).toBeNull();
    });

    it('keeps embeddable GitBook page links in the embeddable route', () => {
        const result = transformPage(createPageResult({ path: 'guides/getting-started' }), true);

        expect(result.href).toBe('/~gitbook/embed/page/guides/getting-started');
    });

    it('resolves a section result to its existing page anchor', () => {
        const result = transformPage(
            createPageResult({
                path: 'guides/getting-started',
                sections: [
                    {
                        id: 'section_authentication',
                        title: 'Authentication',
                        body: 'Synthetic section excerpt',
                        path: 'guides/getting-started#authentication',
                        score: 10,
                        resultType: 'section',
                        urls: {
                            app: 'https://app.gitbook.com/o/example/s/example',
                        },
                    },
                ],
            })
        );

        expect(result.bestSection?.href).toBe('/guides/getting-started#authentication');
    });

    it('keeps relative page behavior when the published space URL is unresolved', () => {
        const result = transformSitePageResult({
            asEmbeddable: false,
            linker,
            pageItem: createPageResult({ path: 'guides/getting-started' }),
            spaceItem,
        });

        expect(result?.href).toBe('/guides/getting-started');
    });

    it('keeps cross-space results on their published destination during a revision preview', () => {
        const otherSpaceItem = { ...spaceItem, id: 'space_sdk', title: 'SDK' };
        const otherSiteSpace = {
            ...siteSpace,
            id: 'site_space_sdk',
            path: 'sdk',
            space: {
                ...siteSpace.space,
                id: otherSpaceItem.id,
                title: otherSpaceItem.title,
            },
            urls: {
                published: 'https://docs.runway.team/handbook/sdk/',
            },
        } as SiteSpace;
        const result = transformSitePageResult({
            asEmbeddable: false,
            linker: revisionLinker,
            pageItem: createPageResult({ path: 'guides/getting-started' }),
            spaceItem: otherSpaceItem,
            siteSpace: otherSiteSpace,
        });

        expect(result?.href).toBe('/handbook/sdk/guides/getting-started');
    });

    it('preserves ranks, scores, and result ordering', () => {
        const external = transformPage(createPageResult());
        const relative = transformPage(
            createPageResult({
                id: 'page_getting_started',
                title: 'Getting started',
                path: 'guides/getting-started',
                score: 20,
                rank: 1,
            })
        );

        const results = orderSearchResultGroups([
            { type: 'pages', results: [{ rank: external.rank, result: external }] },
            { type: 'pages', results: [{ rank: relative.rank, result: relative }] },
        ]);

        expect(results.map(({ id }) => id)).toEqual([relative.id, external.id]);
        expect(results.map(({ rank }) => rank)).toEqual([1, 2]);
        expect(results.map(({ score }) => score)).toEqual([20, 12]);
    });
});

const SEARCH_URL = 'https://docs.example.com/~gitbook/search';

function postRaw(body: string) {
    return POST(
        new NextRequest(SEARCH_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body,
        })
    );
}

describe('POST /~gitbook/search', () => {
    let contextSpy: ReturnType<typeof spyOn<typeof serverActionsLib, 'getServerActionBaseContext'>>;
    let siteURLDataSpy: ReturnType<
        typeof spyOn<typeof middlewareLib, 'getSiteURLDataFromMiddleware'>
    >;
    let searchSiteContentMock: ReturnType<typeof mock>;
    let getPublishedContentSiteMock: ReturnType<typeof mock>;

    beforeEach(() => {
        searchSiteContentMock = mock(() => Promise.resolve({ data: [] }));
        getPublishedContentSiteMock = mock(() => Promise.resolve({ data: { structure: [] } }));
        contextSpy = spyOn(serverActionsLib, 'getServerActionBaseContext').mockResolvedValue({
            dataFetcher: {
                searchSiteContent: searchSiteContentMock,
                getPublishedContentSite: getPublishedContentSiteMock,
                getRevision: mock(() => Promise.resolve({ data: { pages: [] } })),
            },
            linker,
        } as unknown as Awaited<ReturnType<typeof serverActionsLib.getServerActionBaseContext>>);
        siteURLDataSpy = spyOn(middlewareLib, 'getSiteURLDataFromMiddleware').mockResolvedValue({
            organization: 'org_1',
            site: 'site_1',
            space: 'space_1',
            siteSpace: 'sitesp_1',
        } as unknown as Awaited<ReturnType<typeof middlewareLib.getSiteURLDataFromMiddleware>>);
    });

    afterEach(() => {
        contextSpy.mockRestore();
        siteURLDataSpy.mockRestore();
    });

    it.each([
        ['empty body', ''],
        ['malformed JSON', '{not-json'],
    ])('returns 400 on %s without calling upstream services', async (_, body) => {
        const response = await postRaw(body);

        expect(response.status).toBe(400);
        expect(contextSpy).not.toHaveBeenCalled();
        expect(siteURLDataSpy).not.toHaveBeenCalled();
    });

    it.each([
        ['missing query', { scope: { mode: 'all' } }],
        ['non-string query', { query: ['docs'], scope: { mode: 'all' } }],
        ['overlong query', { query: 'a'.repeat(513), scope: { mode: 'all' } }],
        ['invalid searchId', { query: 'docs', searchId: 'not-hex', scope: { mode: 'all' } }],
        ['missing scope', { query: 'docs' }],
        ['unknown scope mode', { query: 'docs', scope: { mode: 'unknown' } }],
        ['current scope without siteSpaceId', { query: 'docs', scope: { mode: 'current' } }],
        [
            'current scope with invalid restrictTo',
            {
                query: 'docs',
                scope: { mode: 'current', siteSpaceId: 'sitesp_1', restrictTo: 'all' },
            },
        ],
        [
            'specific scope with empty siteSpaceId item',
            { query: 'docs', scope: { mode: 'specific', siteSpaceIds: [''] } },
        ],
        [
            'non-boolean asEmbeddable',
            { query: 'docs', asEmbeddable: 'yes', scope: { mode: 'all' } },
        ],
    ])('returns 400 on %s without calling upstream services', async (_, payload) => {
        const response = await postRaw(JSON.stringify(payload));

        expect(response.status).toBe(400);
        expect(contextSpy).not.toHaveBeenCalled();
        expect(siteURLDataSpy).not.toHaveBeenCalled();
    });

    it('returns an empty array for single-character queries', async () => {
        const response = await postRaw(JSON.stringify({ query: 'a', scope: { mode: 'all' } }));

        expect(response.status).toBe(200);
        expect(await response.json<unknown>()).toEqual([]);
        expect(searchSiteContentMock).not.toHaveBeenCalled();
    });

    it('forwards upstream 4xx responses instead of throwing a 500', async () => {
        searchSiteContentMock.mockResolvedValue({
            error: { code: 422, message: 'Invalid search scope' },
        });

        const response = await postRaw(
            JSON.stringify({
                query: 'docs',
                scope: { mode: 'current', siteSpaceId: 'sitesp_missing' },
            })
        );

        expect(response.status).toBe(422);
        expect(await response.json<unknown>()).toEqual({ error: 'Invalid search scope' });
    });

    it('rethrows upstream 5xx responses', async () => {
        searchSiteContentMock.mockResolvedValue({
            error: { code: 503, message: 'Search unavailable' },
        });

        await expect(
            postRaw(JSON.stringify({ query: 'docs', scope: { mode: 'all' } }))
        ).rejects.toThrow('Search unavailable');
    });
});
