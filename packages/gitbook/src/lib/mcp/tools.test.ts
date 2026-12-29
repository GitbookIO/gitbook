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
                'Variant: API',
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

    describe('variants', () => {
        const sections = {
            type: 'sections',
            structure: [
                makeSection([
                    makeSiteSpace({ id: 'guides_v2', title: 'v2', default: true }),
                    makeSiteSpace({ id: 'guides_v1', title: 'v1' }),
                    makeSiteSpace({ id: 'guides_v0', title: 'v0', hidden: true }),
                    makeSiteSpace({ id: 'guides_v1_fr', title: 'v1', language: 'fr' }),
                ]),
                makeSection([
                    makeSiteSpace({ id: 'blog_en', title: 'Blog', default: true }),
                    makeSiteSpace({ id: 'blog_fr', title: 'Blog FR', language: 'fr' }),
                ]),
            ],
        };

        it.each([
            [{}, ['guides_v2', 'guides_v1', 'guides_v0', 'blog_en']],
            [{ variant: 'v1' }, ['guides_v1', 'blog_en']],
            [{ variant: 'v1', language: 'fr' }, ['guides_v1_fr', 'blog_fr']],
            [{ variant: 'v2', language: 'fr' }, ['guides_v2', 'blog_fr']],
        ])('searches the site spaces matching %p', async (args, siteSpaceIds) => {
            const searchSiteContent = mock(async (_params: { scope: unknown }) => ({ data: [] }));
            const searchTool = getSearchTool([], { structure: sections, searchSiteContent });

            await searchTool.handler(
                { query: 'auth', ...args },
                {} as Parameters<typeof searchTool.handler>[1]
            );

            expect(searchSiteContent.mock.calls[0]?.[0].scope).toEqual({
                mode: 'specific',
                siteSpaceIds,
            });
        });

        it.each([
            ['an older version', 'guides_v1', {}, ['guides_v1', 'blog_en']],
            ['a named version', 'guides_v1', { variant: 'v2' }, ['guides_v2', 'blog_en']],
            ['a hidden version', 'guides_v0', {}, ['guides_v0', 'blog_en']],
            [
                'the default version',
                'guides_v2',
                {},
                ['guides_v2', 'guides_v1', 'guides_v0', 'blog_en'],
            ],
        ])('searches %s from the URL of %s', async (_, endpointId, args, siteSpaceIds) => {
            const searchSiteContent = mock(async (_params: { scope: unknown }) => ({ data: [] }));
            const guides = sections.structure[0]?.siteSpaces ?? [];
            const searchTool = getSearchTool([], {
                structure: sections,
                searchSiteContent,
                siteSpace: guides.find(({ id }) => id === endpointId),
                visibleSiteSpaces: guides.filter(({ hidden }) => !hidden),
            });

            await searchTool.handler(
                { query: 'auth', ...args },
                {} as Parameters<typeof searchTool.handler>[1]
            );

            expect(searchSiteContent.mock.calls[0]?.[0].scope).toEqual({
                mode: 'specific',
                siteSpaceIds,
            });
        });

        it('does not let the URL variant override an explicit language with translated titles', async () => {
            const searchSiteContent = mock(async (_params: { scope: unknown }) => ({ data: [] }));
            const translated = [
                makeSiteSpace({ id: 'v2_en', title: 'v2', default: true }),
                makeSiteSpace({ id: 'v1_en', title: 'v1' }),
                makeSiteSpace({ id: 'v1_fr', title: 'Version 1', language: 'fr' }),
            ];
            const searchTool = getSearchTool([], {
                structure: { type: 'siteSpaces', structure: translated },
                searchSiteContent,
                siteSpace: translated[1],
                visibleSiteSpaces: translated,
            });

            await searchTool.handler(
                { query: 'auth', language: 'fr' },
                {} as Parameters<typeof searchTool.handler>[1]
            );

            expect(searchSiteContent.mock.calls[0]?.[0].scope).toEqual({
                mode: 'specific',
                siteSpaceIds: ['v1_fr'],
            });
        });

        it('keeps the URL variant when an explicit language has the same variant title', async () => {
            const searchSiteContent = mock(async (_params: { scope: unknown }) => ({ data: [] }));
            const variants = [
                makeSiteSpace({ id: 'v2_en', title: 'v2', default: true }),
                makeSiteSpace({ id: 'v1_en', title: 'v1' }),
                makeSiteSpace({ id: 'v2_fr', title: 'v2', language: 'fr' }),
                makeSiteSpace({ id: 'v1_fr', title: 'v1', language: 'fr' }),
            ];
            const searchTool = getSearchTool([], {
                structure: { type: 'siteSpaces', structure: variants },
                searchSiteContent,
                siteSpace: variants[1],
                visibleSiteSpaces: variants,
            });

            await searchTool.handler(
                { query: 'auth', language: 'fr' },
                {} as Parameters<typeof searchTool.handler>[1]
            );

            expect(searchSiteContent.mock.calls[0]?.[0].scope).toEqual({
                mode: 'specific',
                siteSpaceIds: ['v1_fr'],
            });
        });

        it('only accepts the visible variants readers choose between', () => {
            const { variant } = getSearchTool([], { structure: sections }).inputSchema;

            expect(variant?.safeParse('v1').success).toBe(true);
            expect(variant?.safeParse('v0').success).toBe(false);
            expect(variant?.safeParse('Blog').success).toBe(false);
        });

        it('accepts and describes a hidden variant when connected to its URL', () => {
            const guides = sections.structure[0]?.siteSpaces ?? [];
            const { variant } = getSearchTool([], {
                structure: sections,
                siteSpace: guides.find(({ id }) => id === 'guides_v0'),
                visibleSiteSpaces: guides.filter(({ hidden }) => !hidden),
            }).inputSchema;

            expect(variant?.safeParse('v0').success).toBe(true);
            expect(variant?.description).toContain(
                'Defaults to "v0", the variant of this server\'s URL.'
            );
        });

        it('describes the current variant on the default URL and omits it on unversioned sections', () => {
            const guides = sections.structure[0]?.siteSpaces ?? [];
            const blog = sections.structure[1]?.siteSpaces ?? [];

            const onGuides = getSearchTool([], {
                structure: sections,
                siteSpace: guides[0],
                visibleSiteSpaces: guides.filter(({ hidden }) => !hidden),
            }).inputSchema.variant;
            const onBlog = getSearchTool([], {
                structure: sections,
                siteSpace: blog[0],
                visibleSiteSpaces: blog,
            }).inputSchema.variant;

            expect(onGuides?.description).toContain(
                'Defaults to every variant. The current variant is "v2".'
            );
            expect(onBlog?.description).toContain('Defaults to every variant.');
            expect(onBlog?.description).not.toContain('The current variant is');
        });

        it('omits the Variant line for results from a section without versions', async () => {
            const structure = {
                type: 'siteSpaces',
                structure: [
                    {
                        id: 'ss_guides',
                        title: 'English',
                        default: true,
                        space: { id: 'space_guides', language: 'en' },
                        urls: { published: 'https://docs.acme.org/' },
                    },
                    {
                        id: 'ss_fr',
                        title: 'Français',
                        default: false,
                        space: { id: 'space_fr', language: 'fr' },
                        urls: { published: 'https://docs.acme.org/fr/' },
                    },
                ],
            };
            const searchTool = getSearchTool([SEARCH_RESULTS[0]!], { structure });

            const result = await searchTool.handler(
                { query: 'overview' },
                {} as Parameters<typeof searchTool.handler>[1]
            );
            const content = result.content as { type: 'text'; text: string }[];

            expect(content[0]?.text).not.toContain('Variant:');
        });

        it('omits the Variant line for hidden variants not listed in the argument', async () => {
            const variants = [
                {
                    id: 'ss_guides',
                    title: 'v2',
                    default: true,
                    space: { id: 'space_guides', language: 'en' },
                    urls: { published: 'https://docs.acme.org/' },
                },
                {
                    id: 'ss_api',
                    title: 'v0',
                    default: false,
                    hidden: true,
                    space: { id: 'space_api', language: 'en' },
                    urls: { published: 'https://docs.acme.org/v0/' },
                },
            ];
            const searchTool = getSearchTool([SEARCH_RESULTS[3]!], {
                structure: { type: 'siteSpaces', structure: variants },
                siteSpace: variants[0],
                visibleSiteSpaces: [variants[0]],
            });

            const result = await searchTool.handler(
                { query: 'auth' },
                {} as Parameters<typeof searchTool.handler>[1]
            );
            const content = result.content as { type: 'text'; text: string }[];

            expect(content[0]?.text).not.toContain('Variant:');
        });

        it('gives the language of each variant, including one alone in its language', () => {
            const structure = {
                type: 'siteSpaces',
                structure: [
                    makeSiteSpace({ id: 'v2', title: 'v2', default: true }),
                    makeSiteSpace({ id: 'v1', title: 'v1' }),
                    makeSiteSpace({ id: 'v1_fr', title: 'Version 1', language: 'fr' }),
                ],
            };
            const { variant } = getSearchTool([], { structure }).inputSchema;

            expect(variant?.description).toContain('en: "v2", "v1"; fr: "Version 1".');
        });

        it('has no variant argument when the variants are translations', () => {
            const structure = {
                type: 'siteSpaces',
                structure: [
                    makeSiteSpace({ id: 'en', title: 'English', default: true }),
                    makeSiteSpace({ id: 'fr', title: 'Français', language: 'fr' }),
                ],
            };

            expect(getSearchTool([], { structure }).inputSchema).not.toHaveProperty('variant');
        });
    });
});

function makeSection(siteSpaces: ReturnType<typeof makeSiteSpace>[]) {
    return { object: 'site-section', siteSpaces };
}

function makeSiteSpace({
    id,
    language = 'en',
    ...rest
}: {
    id: string;
    title: string;
    language?: string;
    default?: boolean;
    hidden?: boolean;
}) {
    return { id, space: { id: `space_${id}`, language }, urls: {}, ...rest };
}

function getSearchTool(
    searchResults: (SearchSpaceResult | SearchRecordResult)[],
    overrides: {
        structure?: unknown;
        siteSpace?: unknown;
        visibleSiteSpaces?: unknown[];
        searchSiteContent?: (params: { scope: unknown }) => Promise<unknown>;
    } = {}
) {
    const context = {
        organizationId: 'org_1',
        site: { id: 'site_1', title: 'Acme' },
        siteSpace: overrides.siteSpace ?? {
            id: 'ss_guides',
            title: 'Guides',
            default: true,
            space: { id: 'space_guides', language: 'en' },
            urls: { published: 'https://docs.acme.org/' },
        },
        visibleSiteSpaces: overrides.visibleSiteSpaces ?? [],
        structure: overrides.structure ?? {
            type: 'siteSpaces',
            structure: [
                {
                    id: 'ss_guides',
                    title: 'Guides',
                    default: true,
                    space: { id: 'space_guides', language: 'en' },
                    urls: { published: 'https://docs.acme.org/' },
                },
                {
                    id: 'ss_api',
                    title: 'API',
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
            searchSiteContent:
                overrides.searchSiteContent ?? (async () => ({ data: searchResults })),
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
