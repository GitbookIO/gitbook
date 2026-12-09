import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test';

import { CustomizationAIMode, type SearchRecordResult, type SearchSpaceResult } from '@gitbook/api';

import { createSiteMcpTools } from './tools';
import type { GitBookSiteContext } from '@/lib/context';
import { createLinker } from '@/lib/links';
import * as tracking from '@/lib/tracking';

const SEARCH_RESULTS: (SearchSpaceResult | SearchRecordResult)[] = [
    {
        type: 'space',
        id: 'space_guides',
        title: 'Guides',
        score: 42,
        pages: [
            {
                id: 'page_2',
                title: 'Guides overview',
                description: '',
                path: 'overview',
                score: 12,
                rank: 2,
                ancestors: [],
                urls: { app: 'https://app.gitbook.com/s/space_guides/overview' },
            },
            {
                id: 'page_4',
                title: 'Guides faq',
                description: '',
                path: 'faq',
                score: 42,
                rank: 4,
                ancestors: [],
                urls: { app: 'https://app.gitbook.com/s/space_guides/faq' },
            },
        ],
    },
    {
        type: 'space',
        id: 'space_unpublished',
        title: 'Unpublished',
        score: 99,
        pages: [
            {
                id: 'page_0',
                title: 'Hidden draft',
                description: '',
                path: 'draft',
                score: 99,
                rank: 1,
                ancestors: [],
                urls: { app: 'https://app.gitbook.com/s/space_unpublished/draft' },
            },
        ],
    },
    {
        type: 'record',
        id: 'record_1',
        title: 'External record',
        description: 'Context description',
        excerpt: 'The part of the thread that matches',
        url: 'https://example.com/record',
        score: 100,
    } as SearchRecordResult,
    {
        type: 'space',
        id: 'space_api',
        title: 'API',
        score: 24,
        pages: [
            {
                id: 'page_1',
                title: 'API auth',
                description: '',
                path: 'auth',
                score: 1,
                rank: 1,
                sections: [
                    {
                        id: 'sec_1',
                        title: 'Tokens',
                        body: 'Bearer tokens',
                        path: 'auth#tokens',
                        score: 1,
                        resultType: 'section',
                        urls: { app: 'https://app.gitbook.com/s/space_api/auth#tokens' },
                    },
                    {
                        id: 'sec_2',
                        title: 'Scopes',
                        ancestors: [{ title: 'Authentication' }],
                        body: 'Token scopes',
                        path: 'auth#scopes',
                        score: 1,
                        resultType: 'section',
                        urls: { app: 'https://app.gitbook.com/s/space_api/auth#scopes' },
                    },
                ],
                ancestors: [{ title: 'Reference' }],
                urls: { app: 'https://app.gitbook.com/s/space_api/auth' },
            },
            {
                id: 'page_3',
                title: 'API errors',
                description: '',
                path: 'errors',
                score: 24,
                rank: 3,
                ancestors: [],
                urls: { app: 'https://app.gitbook.com/s/space_api/errors' },
            },
        ],
    },
];

afterEach(() => {
    mock.restore();
});

describe('searchDocumentation MCP tool', () => {
    it('returns results in the API global rank order across spaces before records', async () => {
        const searchTool = getSearchTool(SEARCH_RESULTS);

        const result = await searchTool.handler(
            { query: 'auth' },
            {} as Parameters<typeof searchTool.handler>[1]
        );
        const content = result.content as { type: 'text'; text: string }[];

        expect(content.map((item) => item.text.split('\n')[0])).toEqual([
            'Title: Reference › API auth',
            'Title: Guides overview',
            'Title: API errors',
            'Title: Guides faq',
            'Title: External record',
        ]);
        expect(content[0]?.text).toBe(
            [
                'Title: Reference › API auth',
                'Section: Tokens',
                'Link: https://docs.acme.org/api/auth#tokens',
                'Content: Bearer tokens',
                'Section: Authentication › Scopes',
                'Link: https://docs.acme.org/api/auth#scopes',
                'Content: Token scopes',
            ].join('\n')
        );
        expect(content[4]?.text).toBe(
            [
                'Title: External record',
                'Link: https://example.com/record',
                'Content: Context description',
                'Excerpt: The part of the thread that matches',
            ].join('\n')
        );
    });

    it.each([
        ['matching pages and records', SEARCH_RESULTS, 5],
        ['no results', [], 0],
    ])('tracks the number of results returned for %s', async (_, searchResults, expected) => {
        const trackSpy = spyOn(tracking, 'trackServerInsightsEvents').mockResolvedValue(undefined);
        const searchTool = getSearchTool(searchResults);

        const result = await searchTool.handler(
            { query: 'auth' },
            {} as Parameters<typeof searchTool.handler>[1]
        );

        expect(result.content).toHaveLength(expected);
        expect(trackSpy).toHaveBeenCalledTimes(1);
        expect(trackSpy.mock.calls[0]?.[0].events).toEqual([
            expect.objectContaining({
                type: 'search_type_query',
                query: 'auth',
                resultsCount: expected,
            }),
        ]);
    });
});

function getSearchTool(searchResults: (SearchSpaceResult | SearchRecordResult)[]) {
    const context = {
        organizationId: 'org_1',
        site: { id: 'site_1', title: 'Acme' },
        siteSpace: {
            id: 'ss_guides',
            space: { id: 'space_guides', language: 'en' },
            urls: { published: 'https://docs.acme.org/' },
        },
        structure: {
            type: 'siteSpaces',
            structure: [
                {
                    id: 'ss_guides',
                    default: true,
                    space: { id: 'space_guides', language: 'en' },
                    urls: { published: 'https://docs.acme.org/' },
                },
                {
                    id: 'ss_api',
                    default: false,
                    space: { id: 'space_api', language: 'en' },
                    urls: { published: 'https://docs.acme.org/api/' },
                },
            ],
        },
        customization: { ai: { mode: CustomizationAIMode.None } },
        linker: createLinker({
            host: 'docs.acme.org',
            siteBasePath: '/',
            spaceBasePath: '/',
        }),
        dataFetcher: {
            searchSiteContent: async () => ({ data: searchResults }),
        },
    } as unknown as GitBookSiteContext;

    const tools = createSiteMcpTools(context, {
        request: new Request('https://docs.acme.org/~gitbook/mcp'),
    });
    const searchTool = tools.find((tool) => tool.name === 'searchDocumentation');
    if (!searchTool) {
        throw new Error('searchDocumentation tool not found');
    }

    return searchTool;
}
