import { afterAll, afterEach, describe, expect, it, mock } from 'bun:test';

import type { SiteURLData } from '@/lib/context';

const cacheLife = mock((_profile: unknown) => {});
const cacheTag = mock((..._tags: string[]) => {});

const realNextCache = await import('next/cache');
mock.module('next/cache', () => ({ ...realNextCache, cacheLife, cacheTag }));

const realGlobals = await import('@/lib/env/globals');
mock.module('@/lib/env/globals', () => ({
    ...realGlobals,
    GITBOOK_API_URL: 'https://api.example.com/cache/',
}));

const { createDataFetcher } = await import('./api');
const { fetchSiteContextByURLLookup, getBaseContext } = await import('@/lib/context');
const { servePageMarkdown } = await import('@/routes/markdownPage');

const originalFetch = globalThis.fetch;

afterAll(() => mock.restore());
afterEach(() => {
    globalThis.fetch = originalFetch;
    cacheLife.mockClear();
    cacheTag.mockClear();
});

describe('searchSiteContent', () => {
    it('reaches the API through the gateway on every search, without caching', async () => {
        const fetchMock = mock((_input: unknown, _init?: RequestInit) =>
            Promise.resolve(Response.json({ items: [] }))
        );
        globalThis.fetch = fetchMock as unknown as typeof fetch;
        const dataFetcher = createDataFetcher({ apiToken: 'site-token' });
        const params = {
            organizationId: 'org-1',
            siteId: 'site-1',
            query: 'test',
            scope: { mode: 'all' as const },
        };

        expect(await dataFetcher.searchSiteContent(params)).toEqual({ data: [] });
        expect(await dataFetcher.searchSiteContent(params)).toEqual({ data: [] });

        expect(fetchMock).toHaveBeenCalledTimes(2);
        const [input, init] = fetchMock.mock.calls[0]!;
        expect(String(input)).toBe(
            'https://api.example.com/cache/v1/orgs/org-1/sites/site-1/search'
        );
        expect(new Headers(init?.headers).get('authorization')).toBe('Bearer site-token');
        expect(cacheLife).not.toHaveBeenCalled();
        expect(cacheTag).not.toHaveBeenCalled();
    });
});

describe('site change request previews', () => {
    it('renders the Markdown pinned by the change request when the live space differs', async () => {
        const sitePath = '/cache/v1/orgs/org-1/sites/site-1';
        const spacePath = '/cache/v1/spaces/space-1';
        const liveRevisionPath = `${spacePath}/revisions/live-space-revision`;
        const savedRevisionPath = `${sitePath}/revisions/saved-site-revision/content/space-1`;
        const siteURL = 'https://docs.example.com';
        const urls = { app: 'https://app.example.com', published: siteURL };
        const space = {
            id: 'space-1',
            organization: 'org-1',
            title: 'Docs',
            revision: 'live-space-revision',
            urls,
        };
        const guide = {
            id: 'guide-1',
            type: 'document',
            title: 'Guide',
            path: 'guide',
            pages: [],
        };
        const responses = new Map<string, object>([
            [
                `${sitePath}/published`,
                {
                    site: { id: 'site-1', title: 'Docs', visibility: 'public', urls },
                    structure: {
                        type: 'siteSpaces',
                        structure: [{ id: 'variant-1', space, path: '', default: true }],
                    },
                    customizations: { siteSpaces: { 'variant-1': {} }, site: {} },
                    scripts: [],
                },
            ],
            [spacePath, space],
            [
                liveRevisionPath,
                {
                    id: 'computed-live-space-revision',
                    type: 'computed',
                    sourceRevision: 'live-space-revision',
                    pages: [guide],
                },
            ],
            [`${liveRevisionPath}/page/guide-1`, { markdown: '# Guide\n\nLive content.\n' }],
            [
                `${sitePath}/change-requests/42`,
                { id: 'cr_1', number: 42, siteRevision: 'saved-site-revision' },
            ],
            [
                savedRevisionPath,
                {
                    id: 'computed-saved-space-revision',
                    type: 'computed',
                    sourceRevision: 'saved-space-revision',
                    pages: [guide],
                },
            ],
            [`${savedRevisionPath}/page/guide-1`, { markdown: '# Guide\n\nSaved content.\n' }],
        ]);
        const fetchMock = mock(async (input: string | URL | Request) => {
            const pathname = new URL(input instanceof Request ? input.url : input).pathname;
            const data = responses.get(pathname);
            if (!data) {
                throw new Error(`Unexpected API request: ${pathname}`);
            }
            return Response.json(data);
        });
        globalThis.fetch = fetchMock as unknown as typeof fetch;

        const liveURLData: SiteURLData = {
            apiToken: 'site-token',
            organization: 'org-1',
            site: 'site-1',
            siteSpace: 'variant-1',
            space: 'space-1',
            siteBasePath: '/',
            basePath: '/',
            imagesContextId: 'image-context',
            displayAgentInstructions: false,
        };
        const loadContext = (siteURLData: SiteURLData) =>
            fetchSiteContextByURLLookup(
                getBaseContext({ siteURL, siteURLData, urlMode: 'url-host' }),
                siteURLData
            );

        const liveContext = await loadContext(liveURLData);
        const livePage = await servePageMarkdown(liveContext, 'guide');
        expect(livePage.status).toBe(200);
        expect(await livePage.text()).toContain('Live content.');

        const previewPath = '/~/change-requests/42/';
        const previewContext = await loadContext({
            ...liveURLData,
            siteChangeRequest: 42,
            siteBasePath: previewPath,
            basePath: previewPath,
        });
        expect(previewContext.revisionId).toBe('saved-space-revision');
        const previewPage = await servePageMarkdown(previewContext, 'guide');
        expect(previewPage.status).toBe(200);
        expect(await previewPage.text()).toContain('Saved content.');
    });
});

describe('document and page metadata caching', () => {
    it('parses raw document JSON fetched via getRevisionPageDocument', async () => {
        const document = { object: 'document' as const, data: {}, nodes: [] };
        const fetchMock = mock(() =>
            Promise.resolve(
                new Response(JSON.stringify(document), {
                    status: 200,
                    headers: { 'content-type': 'application/json' },
                })
            )
        );
        globalThis.fetch = fetchMock as unknown as typeof fetch;

        const dataFetcher = createDataFetcher({ apiToken: 'site-token' });
        const result = await dataFetcher.getRevisionPageDocument({
            spaceId: 'space-1',
            revisionId: 'rev-1',
            pageId: 'page-1',
        });

        expect(result).toEqual({ data: document });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('strips embedded document and markdown from getRevisionPageByPath results', async () => {
        const fetchMock = mock(() =>
            Promise.resolve(
                Response.json({
                    id: 'page-1',
                    type: 'document',
                    title: 'Large Table',
                    path: 'large-table',
                    git: { oid: 'oid-1', path: 'large-table.md' },
                    document: { object: 'document', data: {}, nodes: [] },
                    markdown: '# Large Table',
                })
            )
        );
        globalThis.fetch = fetchMock as unknown as typeof fetch;

        const dataFetcher = createDataFetcher({ apiToken: 'site-token' });
        const result = await dataFetcher.getRevisionPageByPath({
            spaceId: 'space-1',
            revisionId: 'rev-1',
            path: 'large-table',
            metadata: true,
        });

        expect(result.data as unknown).toEqual({
            id: 'page-1',
            type: 'document',
            title: 'Large Table',
            path: 'large-table',
            git: { oid: 'oid-1', path: 'large-table.md' },
        });
        expect('document' in (result.data ?? {})).toBe(false);
        expect('markdown' in (result.data ?? {})).toBe(false);
    });
});
