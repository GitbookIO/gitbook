import { describe, expect, it, mock } from 'bun:test';

import {
    CustomizationAIMode,
    type RevisionPage,
    type SiteSection,
    type SiteSpace,
    type SiteStructure,
} from '@gitbook/api';

import type { GitBookSiteContext } from '@/lib/context';
import { createLinker } from '@/lib/links';

mock.module('server-only', () => ({}));

const { serveLLMsTxt } = await import('./llms');

function pages(prefix: string, count: number): RevisionPage[] {
    return Array.from(
        { length: count },
        (_, index) =>
            ({
                id: `${prefix}-${index}`,
                type: 'document',
                title: `${prefix} page ${index}`,
                description: 'x'.repeat(200),
                path: `${prefix}-page-${index}`,
                pages: [],
            }) as unknown as RevisionPage
    );
}

function siteSpace(
    id: string,
    options: { path: string; language?: string; default?: boolean }
): SiteSpace {
    return {
        object: 'site-space',
        id,
        title: id,
        path: options.path,
        default: options.default ?? false,
        draft: false,
        urls: { published: `https://docs.example.com/docs/${id}/` },
        space: { id: `space-${id}`, revision: `revision-${id}`, language: options.language },
    } as unknown as SiteSpace;
}

function section(
    id: string,
    options: { path: string; default?: boolean; siteSpaces: SiteSpace[] }
): SiteSection {
    return {
        object: 'site-section',
        id,
        title: id,
        path: options.path,
        default: options.default ?? false,
        draft: false,
        siteSpaces: options.siteSpaces,
        urls: {},
    } as unknown as SiteSection;
}

function createRootContext(
    sections: SiteSection[],
    revisions: Record<string, RevisionPage[]>,
    options: {
        mcp?: boolean;
        ai?: boolean;
        description?: string;
        localizedDescription?: Record<string, string>;
    } = {}
) {
    const rootSection = sections[0]!;
    const rootSiteSpace = rootSection.siteSpaces[0]!;
    const structure = { type: 'sections', structure: sections } as SiteStructure;

    return {
        site: { id: 'site-1', title: 'Docs' },
        locale: 'en',
        structure,
        sections: { list: sections, current: rootSection },
        siteSpace: rootSiteSpace,
        siteSpaces: rootSection.siteSpaces,
        revision: { pages: revisions[rootSiteSpace.id] },
        customization: {
            ai: { mode: options.ai ? CustomizationAIMode.Assistant : undefined },
            pageActions: { items: options.mcp ? ['mcp'] : [] },
            mcp: { enabled: options.mcp ?? false },
            description: options.description,
            localizedDescription: options.localizedDescription,
        },
        linker: createLinker({
            host: 'docs.example.com',
            siteBasePath: '/docs/',
            spaceBasePath: '/docs/',
        }),
        dataFetcher: {
            getSpace: async ({ spaceId }: { spaceId: string }) => ({
                data: { id: spaceId, revision: `revision-${spaceId.replace('space-', '')}` },
            }),
            getRevision: async ({ spaceId }: { spaceId: string }) => ({
                data: { pages: revisions[spaceId.replace('space-', '')] },
            }),
        },
    } as unknown as GitBookSiteContext;
}

/**
 * The context of a section's default site space, as served at the section's path.
 */
function withSection(
    context: GitBookSiteContext,
    section: SiteSection,
    revisions: Record<string, RevisionPage[]>
): GitBookSiteContext {
    const siteSpace = section.siteSpaces.find((siteSpace) => siteSpace.default)!;
    return {
        ...context,
        sections: { ...context.sections!, current: section },
        siteSpace,
        siteSpaces: section.siteSpaces,
        revision: { ...context.revision, pages: revisions[siteSpace.id]! },
        linker: createLinker({
            host: 'docs.example.com',
            siteBasePath: '/docs/',
            spaceBasePath: `/docs/${section.path}/`,
        }),
    };
}

/**
 * Extract file links like the reference llms.txt parser, which splits sections on `##` and
 * fails on any line in a section that is not a link.
 */
function parseFileLinks(text: string): string[] {
    const sections = text.split(/^##\s*.*$/m).slice(1);
    return sections.flatMap((section) =>
        section
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => {
                const match = line.match(/-\s*\[[^\]]+\]\(([^)]+)\)/);
                if (!match) {
                    throw new Error(`Not a link: ${line}`);
                }
                return match[1]!;
            })
    );
}

describe('serveLLMsTxt', () => {
    it('links a split-out section to the variant in the listed language', async () => {
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
                section('reference', {
                    path: 'reference',
                    siteSpaces: [
                        siteSpace('reference-fr', { path: 'fr', language: 'fr', default: true }),
                        siteSpace('reference-en', { path: 'en' }),
                    ],
                }),
            ],
            {
                'guides-en': pages('guides', 5),
                'reference-fr': pages('reference-fr', 5),
                'reference-en': pages('reference-en', 600),
            }
        );

        const output = await (await serveLLMsTxt(context)).text();

        expect(output.length).toBeLessThanOrEqual(100_000);
        expect(output).toContain('(https://docs.example.com/docs/reference/en/llms.txt)');
        expect(output).not.toContain('(https://docs.example.com/docs/reference/llms.txt)');
    });

    it('keeps a section inline when several variants are listed without its default', async () => {
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
                section('reference', {
                    path: 'reference',
                    siteSpaces: [
                        siteSpace('reference-fr', { path: 'fr', language: 'fr', default: true }),
                        siteSpace('reference-v1', { path: 'v1' }),
                        siteSpace('reference-v2', { path: 'v2' }),
                    ],
                }),
            ],
            {
                'guides-en': pages('guides', 5),
                'reference-fr': pages('reference-fr', 5),
                'reference-v1': pages('reference-v1', 300),
                'reference-v2': pages('reference-v2', 300),
            }
        );

        const output = await (await serveLLMsTxt(context)).text();

        expect(output.length).toBeLessThanOrEqual(100_000);
        expect(output).toContain('## reference');
        expect(output).toContain('/docs/reference/v1/llms.txt)');
        expect(output).not.toContain('(https://docs.example.com/docs/reference/llms.txt)');
    });

    it('points agents to the MCP server below the title', async () => {
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
            ],
            { 'guides-en': pages('guides', 5) },
            { mcp: true }
        );

        const output = await (await serveLLMsTxt(context)).text();

        expect(output).toStartWith(
            '# Docs\n\n> Agents can also search and read this documentation through its [MCP server](https://docs.example.com/docs/~gitbook/mcp).\n'
        );
    });

    it('describes the site in the root index only, before the MCP server', async () => {
        const reference = section('reference', {
            path: 'reference',
            siteSpaces: [siteSpace('reference-en', { path: 'en', default: true })],
        });
        const revisions = {
            'guides-en': pages('guides', 5),
            'reference-en': pages('reference', 5),
        };
        const guides = section('guides', {
            path: 'guides',
            default: true,
            siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
        });
        const context = createRootContext([guides, reference], revisions, {
            mcp: true,
            description: 'Guides for building with the Example platform',
            localizedDescription: { fr: 'Guides pour la plateforme Example' },
        });

        const root = await (await serveLLMsTxt(context)).text();
        expect(root).toStartWith(
            '# Docs\n\n> Guides for building with the Example platform\n>\n> Agents can also search and read this documentation through its [MCP server](https://docs.example.com/docs/~gitbook/mcp).\n'
        );

        const localized = await (
            await serveLLMsTxt({ ...context, locale: 'fr' } as GitBookSiteContext)
        ).text();
        expect(localized).toStartWith('# Docs\n\n> Guides pour la plateforme Example\n');

        const child = await (await serveLLMsTxt(withSection(context, reference, revisions))).text();
        expect(child).not.toContain('Example platform');
        expect(child).toContain('> This index lists part of the site.');
    });

    it('serves split-out files whose links llms.txt parsers can extract', async () => {
        const reference = section('reference', {
            path: 'reference',
            siteSpaces: [siteSpace('reference-en', { path: 'en', default: true })],
        });
        const revisions = {
            'guides-en': pages('guides', 5),
            'reference-en': pages('reference', 600),
        };
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
                reference,
            ],
            revisions,
            { ai: true }
        );

        const root = await (await serveLLMsTxt(context)).text();
        const childURL = 'https://docs.example.com/docs/reference/llms.txt';
        expect(parseFileLinks(root)).toContain(childURL);

        const child = await (await serveLLMsTxt(withSection(context, reference, revisions))).text();
        expect(child).toContain('agentic ask interface');
        expect(parseFileLinks(child)).toHaveLength(600);
    });

    it('fetches live revisions via getSpace for non-root site spaces instead of trusting siteSpace.space.revision', async () => {
        const referenceSpace = siteSpace('reference-en', { path: 'en', default: true });
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
                section('reference', {
                    path: 'reference',
                    siteSpaces: [referenceSpace],
                }),
            ],
            {
                'guides-en': pages('guides', 1),
                'reference-en': [],
            }
        );

        const getSpace = mock(async ({ spaceId }: { spaceId: string }) => ({
            data: { id: spaceId, revision: 'fresh-revision' },
        }));
        const getRevision = mock(async ({ revisionId }: { revisionId: string }) => ({
            data: {
                pages:
                    revisionId === 'fresh-revision'
                        ? pages('fresh-reference', 1)
                        : pages('stale-reference', 1),
            },
        }));

        context.shareKey = 'share-1';
        context.dataFetcher = {
            getSpace,
            getRevision,
        } as unknown as GitBookSiteContext['dataFetcher'];

        const output = await (await serveLLMsTxt(context)).text();

        expect(getSpace).toHaveBeenCalledWith({
            spaceId: referenceSpace.space.id,
            shareKey: 'share-1',
        });
        expect(getRevision).toHaveBeenCalledWith({
            spaceId: referenceSpace.space.id,
            revisionId: 'fresh-revision',
        });
        expect(output).toContain('fresh-reference page 0');
        expect(output).not.toContain('stale-reference page 0');
    });

    it('uses siteSpace.space.revision directly when siteRevision is set', async () => {
        const referenceSpace = siteSpace('reference-en', { path: 'en', default: true });
        const context = createRootContext(
            [
                section('guides', {
                    path: 'guides',
                    default: true,
                    siteSpaces: [siteSpace('guides-en', { path: 'en', default: true })],
                }),
                section('reference', {
                    path: 'reference',
                    siteSpaces: [referenceSpace],
                }),
            ],
            {
                'guides-en': pages('guides', 1),
                'reference-en': [],
            }
        );

        const getSpace = mock(async ({ spaceId }: { spaceId: string }) => ({
            data: { id: spaceId, revision: 'fresh-revision' },
        }));
        const getRevision = mock(async () => ({
            data: { pages: pages('pinned-reference', 1) },
        }));

        context.siteRevision = 'site-rev-1';
        context.dataFetcher = {
            getSpace,
            getRevision,
        } as unknown as GitBookSiteContext['dataFetcher'];

        const output = await (await serveLLMsTxt(context)).text();

        expect(getSpace).not.toHaveBeenCalled();
        expect(getRevision).toHaveBeenCalledWith({
            spaceId: referenceSpace.space.id,
            revisionId: referenceSpace.space.revision,
        });
        expect(output).toContain('pinned-reference page 0');
    });
});
