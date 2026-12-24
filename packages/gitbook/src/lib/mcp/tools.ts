import type { McpServer, ToolCallback } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { ZodRawShape } from 'zod';

import {
    AgentFeedbackSource,
    RevisionPageType,
    SiteInsightsDisplayContext,
    type SiteSpace,
    type SiteStructure,
} from '@gitbook/api';

import { getPageMarkdownForMcp } from './pageSections';
import {
    type SearchResultGroup,
    orderSearchResultGroups,
} from '@/app/sites/dynamic/[mode]/[siteURL]/[siteData]/~gitbook/search/orderSearchResults';
import type { SearchSiteContentScope } from '@/components/Search/search-types';
import { resolveSitePageFromURL } from '@/components/SitePage/fetch';
import { isAIEnabled } from '@/components/utils/isAIChatEnabled';
import {
    AGENT_FEEDBACK_GOAL_MAX_LENGTH,
    AGENT_FEEDBACK_MAX_LENGTH,
    agentFeedbackDescriptions,
    parseAgentFeedbackPageURL,
} from '@/lib/agentFeedback';
import { submitAgentFeedback } from '@/lib/agentFeedback/server';
import { renderAskSourcesMarkdown, streamSiteAskAnswer } from '@/lib/ask';
import { getAskVisitorAgent } from '@/lib/ask-visitor';
import { type GitBookSiteContext, fetchSiteContextForSiteSpace } from '@/lib/context';
import { getExposableError, getPageDocument, throwIfDataError } from '@/lib/data';
import { getLogger } from '@/lib/logger';
import { fromPageMarkdown, getMarkdownForPageInSpace, toPageMarkdown } from '@/lib/markdownPage';
import { joinPathWithBaseURL } from '@/lib/paths';
import {
    findSiteSpaceBy,
    getSiteSpaceLanguages,
    getSiteStructureSections,
    isOnNonDefaultVersion,
    listAllSiteSpaces,
    normalizeLanguage,
} from '@/lib/sites';
import { trackServerInsightsEvents } from '@/lib/tracking';
import { waitUntil } from '@/lib/waitUntil';

/**
 * One tool the site's MCP server exposes.
 */
export interface SiteMcpTool<Args extends ZodRawShape = ZodRawShape> {
    name: string;
    description: string;
    /**
     * Zod shape of the tool arguments, passed as-is to `server.tool`.
     */
    inputSchema: Args;
    annotations: ToolAnnotations;
    handler: ToolCallback<Args>;
}

/**
 * Build the tools the site's MCP server exposes, for the site the request is served from.
 */
export function createSiteMcpTools(
    context: GitBookSiteContext,
    options: {
        /**
         * The MCP request being served, attached to the insights events the tools emit.
         */
        request: Request;
    }
): SiteMcpTool[] {
    const { request } = options;
    const { dataFetcher, linker, site } = context;
    const siteUrl = context.siteSpace.urls.published;
    const examplePageURL = siteUrl ? joinPathWithBaseURL(siteUrl, 'getting-started') : undefined;
    const endpointLanguage = normalizeLanguage(context.siteSpace.space.language);
    const siteLanguages = getSiteSpaceLanguages(listAllSiteSpaces(context.structure));
    // The site advertises its default variant's URL: a client on another version chose it.
    const defaultVariant = isOnNonDefaultVersion(context.siteSpace, context.visibleSiteSpaces)
        ? context.siteSpace.title
        : undefined;
    const listedVariants = listVariants(context.structure).filter(
        (variant) =>
            !variant.hidden || (defaultVariant !== undefined && variant.id === context.siteSpace.id)
    );
    const aiEnabled = isAIEnabled(context.customization.ai.mode);

    const tools: SiteMcpTool[] = [
        defineTool({
            name: 'searchDocumentation',
            description: `Search across the documentation to find relevant information, code examples, API references, and guides. Use this tool when you need to answer questions about ${site.title}, find specific documentation, understand how features work, or locate implementation details. Accepts both natural-language questions and specific keywords (features, settings, functions, or error messages). Each result links to its best-matching sections; pass a link to \`getPage\` to read that section.${aiEnabled ? ' To get a synthesized answer instead of matching pages, use `askQuestion`.' : ''}`,
            inputSchema: {
                query: z.string(),
                ...languageArgument(siteLanguages, endpointLanguage),
                ...variantArgument({
                    variants: listedVariants,
                    endpointVariant: context.siteSpace,
                    defaultVariant,
                }),
            },
            annotations: {
                title: 'Search documentation',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            handler: async ({ query, language, variant }) => {
                // zod can't type `language` and `variant`, since not every site declares them.
                const searchLanguage = typeof language === 'string' ? language : endpointLanguage;
                const results = await throwIfDataError(
                    dataFetcher.searchSiteContent({
                        organizationId: context.organizationId,
                        siteId: site.id,
                        query,
                        scope: getSearchScope({
                            structure: context.structure,
                            language: searchLanguage,
                            variant: typeof variant === 'string' ? variant : undefined,
                            defaultVariant,
                        }),
                        // Agents read results in full: request expanded sections and richer excerpts.
                        expandSections: true,
                    })
                );

                if (siteLanguages.length > 1) {
                    const labels = {
                        siteId: site.id,
                        language: searchLanguage,
                        languageSource: language ? 'argument' : 'endpoint',
                    };
                    getLogger().subLogger('mcp', { labels }).info('searchDocumentation language');
                }

                const groups: SearchResultGroup<{ type: 'text'; text: string }>[] = results.map(
                    (result) => {
                        if (result.type === 'record') {
                            const lines = [`Title: ${result.title}`, `Link: ${result.url}`];
                            if (result.description) {
                                lines.push(`Content: ${result.description}`);
                            }
                            if (result.excerpt) {
                                lines.push(`Excerpt: ${result.excerpt}`);
                            }
                            return {
                                type: 'context',
                                results: [{ type: 'text', text: lines.join('\n') }],
                            };
                        }

                        const found = findSiteSpaceBy(
                            context.structure,
                            (siteSpace) => siteSpace.space.id === result.id
                        );
                        const spaceURL = found?.siteSpace.urls.published;
                        if (!spaceURL) {
                            return { type: 'pages', results: [] };
                        }
                        const isVariant = listedVariants.includes(found.siteSpace);

                        return {
                            type: 'pages',
                            results: result.pages.map((pageResult) => {
                                const toURL = (path: string) =>
                                    linker.toAbsoluteURL(
                                        linker.toLinkForContent(joinPathWithBaseURL(spaceURL, path))
                                    );
                                const sections = (pageResult.sections ?? []).filter(
                                    (entry) => entry.body
                                );

                                const lines = [
                                    `Title: ${joinTitles([...pageResult.ancestors, pageResult])}`,
                                ];
                                if (isVariant) {
                                    lines.push(`Variant: ${found.siteSpace.title}`);
                                }
                                if (sections.length === 0) {
                                    lines.push(`Link: ${toURL(pageResult.path)}`);
                                }
                                for (const section of sections) {
                                    // A page-level match comes with an arbitrary section: link the page.
                                    const isPageMatch = section.resultType === 'page';
                                    if (!isPageMatch && section.title) {
                                        const headings = joinTitles([
                                            ...(section.ancestors ?? []),
                                            { title: section.title },
                                        ]);
                                        lines.push(`Section: ${headings}`);
                                    }
                                    lines.push(
                                        `Link: ${toURL(isPageMatch ? pageResult.path : section.path)}`
                                    );
                                    lines.push(`Content: ${section.body}`);
                                }

                                return {
                                    rank: pageResult.rank,
                                    result: {
                                        type: 'text',
                                        text: lines.join('\n'),
                                    },
                                };
                            }),
                        };
                    }
                );

                const content = orderSearchResultGroups(groups);

                trackMcpEvent({
                    organizationId: context.organizationId,
                    siteId: site.id,
                    events: [
                        {
                            type: 'search_type_query',
                            query,
                            resultsCount: content.length,
                            location: {
                                displayContext: SiteInsightsDisplayContext.Mcp,
                            },
                        },
                    ],
                    request,
                });

                return { content };
            },
        }),

        defineTool({
            name: 'getPage',
            description: `Fetch the full markdown content of a specific documentation page from ${site.title}. Use this when you have a page URL and want to read its content. Accepts full URLs (e.g. ${examplePageURL}). Since \`searchDocumentation\` returns partial content, use \`getPage\` to retrieve the complete page when you need more details. A URL with a #anchor, like the section links \`searchDocumentation\` returns, returns only that section. A very long page returns its outline, with a link to each section, and its start. The content includes links you can follow to navigate to related pages.`,
            inputSchema: {
                url: z
                    .string()
                    .describe('The URL of the page to fetch')
                    .transform((value, ctx) => {
                        if (URL.canParse(value)) {
                            return value;
                        }
                        if (URL.canParse(`https://${value}`)) {
                            return `https://${value}`;
                        }
                        ctx.addIssue({
                            code: z.ZodIssueCode.custom,
                            message: `"${value}" is not a valid URL. Expected a full URL like ${examplePageURL}`,
                        });
                        return z.NEVER;
                    }),
            },
            annotations: {
                title: 'Get page content',
                readOnlyHint: true,
                destructiveHint: false,
                idempotentHint: true,
                openWorldHint: true,
            },
            handler: async ({ url }) => {
                try {
                    const resolved = await resolveSitePageFromURL(context, url);
                    if (!resolved) {
                        return {
                            content: [{ type: 'text', text: `Page not found: "${url}"` }],
                            isError: true,
                        };
                    }

                    const { page, siteSpace } = resolved;
                    const markdown = await getPageMarkdownForMcp({
                        markdown: await getMarkdownForPageInSpace(context, siteSpace, page),
                        url,
                        getDocument: async () =>
                            page.type === RevisionPageType.Document
                                ? getPageDocument(
                                      await fetchSiteContextForSiteSpace(context, siteSpace),
                                      page
                                  )
                                : null,
                    });

                    trackMcpEvent({
                        organizationId: context.organizationId,
                        siteId: site.id,
                        events: [
                            {
                                type: 'page_view',
                                location: {
                                    displayContext: SiteInsightsDisplayContext.Mcp,
                                    page: resolved.page.id,
                                    space: resolved.siteSpace.space.id,
                                    revision: resolved.siteSpace.space.revision,
                                },
                            },
                        ],
                        request,
                    });

                    return { content: [{ type: 'text', text: markdown }] };
                } catch (error) {
                    const exposable = getExposableError(error);
                    return {
                        content: [{ type: 'text', text: exposable.message }],
                        isError: true,
                    };
                }
            },
        }),
    ];

    // Only expose the answer tool when the site has AI enabled, since it relies on
    // the same AI search backend that powers the site's "ask a question" experience.
    if (aiEnabled) {
        tools.push(
            defineTool({
                name: 'askQuestion',
                description: `Ask a natural-language question about ${site.title} and get a synthesized answer, with links to the source pages. Prefer this over \`searchDocumentation\` when you want a direct answer to a question rather than a list of matching pages; use \`searchDocumentation\`/\`getPage\` when you need to browse or read full pages yourself.`,
                inputSchema: {
                    question: z
                        .string()
                        .describe(`The natural-language question to answer about ${site.title}.`),
                    goal: z
                        .string()
                        .optional()
                        .describe(
                            'The broader end goal you are ultimately trying to accomplish (as/on behalf of the user). Used to tailor the answer to be most useful for your goal. Optional.'
                        ),
                },
                annotations: {
                    title: 'Ask a question',
                    readOnlyHint: true,
                    destructiveHint: false,
                    idempotentHint: false,
                    openWorldHint: true,
                },
                handler: async ({ question, goal }) => {
                    try {
                        const trimmedQuestion = question.trim();
                        if (!trimmedQuestion) {
                            return {
                                content: [
                                    {
                                        type: 'text',
                                        text: 'Please provide a question to answer.',
                                    },
                                ],
                                isError: true,
                            };
                        }

                        const trimmedGoal = goal?.trim() || undefined;

                        // The MCP server is stateless, so the `clientInfo` from `initialize` isn't
                        // available here: rely on the HTTP user agent, as the `ask_question` event does.
                        const answer = await streamSiteAskAnswer(context, trimmedQuestion, {
                            goal: trimmedGoal,
                            visitorAgent: getAskVisitorAgent(request.headers),
                        });

                        trackMcpEvent({
                            organizationId: context.organizationId,
                            siteId: site.id,
                            events: [
                                {
                                    type: 'ask_question',
                                    query: trimmedQuestion,
                                    ...(trimmedGoal ? { goal: trimmedGoal } : {}),
                                    location: {
                                        displayContext: SiteInsightsDisplayContext.Mcp,
                                    },
                                },
                            ],
                            request,
                        });

                        if (!answer || !answer.answer || !('markdown' in answer.answer)) {
                            return {
                                content: [
                                    {
                                        type: 'text',
                                        text: "We couldn't answer this question.",
                                    },
                                ],
                            };
                        }

                        const answerMarkdown = toPageMarkdown(
                            await fromPageMarkdown(context, {
                                markdown: answer.answer.markdown,
                                pagePath: '',
                            })
                        );
                        const sourcesMarkdown = await renderAskSourcesMarkdown(
                            context,
                            answer.sources ?? []
                        );

                        let text = answerMarkdown.trim();
                        if (sourcesMarkdown) {
                            text += `\n\n# Sources\n\n${sourcesMarkdown}`;
                        }

                        return { content: [{ type: 'text', text }] };
                    } catch (error) {
                        const exposable = getExposableError(error);
                        return {
                            content: [{ type: 'text', text: exposable.message }],
                            isError: true,
                        };
                    }
                },
            })
        );
    }

    tools.push(
        defineTool({
            name: 'sendFeedback',
            description: `Report an issue in the documentation of ${site.title} so the team can fix it. Use it whenever, while helping a user, you come across content that is outdated, contradictory, missing information, or otherwise unhelpful. Also use it when the user themselves reports a problem with the docs, even if you could not verify it yourself. If it's your own observation, do a quick sanity check that the issue is real before reporting — no need to exhaustively re-read the page. Send one call per distinct issue and do not report the same issue twice in a conversation. Do not use this tool to confirm that a page is accurate; it is for reporting problems only.`,
            inputSchema: {
                content: z
                    .string()
                    .min(1)
                    .max(AGENT_FEEDBACK_MAX_LENGTH)
                    .describe(agentFeedbackDescriptions.finding),
                pageUrl: z
                    .string()
                    .describe(agentFeedbackDescriptions.pageURL(siteUrl))
                    .transform((value, ctx) => {
                        const url = parseAgentFeedbackPageURL(value, siteUrl);
                        if (!url) {
                            ctx.addIssue({
                                code: z.ZodIssueCode.custom,
                                message: `"${value}" is not a valid URL on this site. Expected a full URL like ${examplePageURL}`,
                            });
                            return z.NEVER;
                        }

                        return url;
                    }),
                goal: z
                    .string()
                    .max(AGENT_FEEDBACK_GOAL_MAX_LENGTH)
                    .optional()
                    .describe(agentFeedbackDescriptions.goal),
            },
            annotations: {
                title: 'Send feedback',
                readOnlyHint: false,
                destructiveHint: false,
                idempotentHint: false,
                openWorldHint: true,
            },
            handler: async ({ content, pageUrl, goal }) => {
                try {
                    const result = await submitAgentFeedback(context, {
                        feedback: content,
                        goal,
                        page: pageUrl,
                        source: AgentFeedbackSource.Mcp,
                    });

                    if (!result.submitted) {
                        return {
                            content: [{ type: 'text', text: result.error }],
                            isError: true,
                        };
                    }

                    trackMcpEvent({
                        organizationId: context.organizationId,
                        siteId: site.id,
                        events: [
                            {
                                type: 'agent_feedback',
                                location: {
                                    displayContext: SiteInsightsDisplayContext.Mcp,
                                    page: result.page.pageId,
                                    space: result.page.spaceId,
                                    revision: result.page.revisionId,
                                },
                            },
                        ],
                        request,
                    });

                    return {
                        content: [{ type: 'text', text: 'Feedback recorded. Thank you.' }],
                    };
                } catch (error) {
                    const exposable = getExposableError(error);
                    return {
                        content: [{ type: 'text', text: exposable.message }],
                        isError: true,
                    };
                }
            },
        })
    );

    return tools;
}

/**
 * The optional `language` argument of the search tool, only on sites with several languages.
 */
function languageArgument(languages: string[], defaultLanguage: string) {
    const [first, ...rest] = languages;
    if (!first || rest.length === 0) {
        return undefined;
    }

    return {
        language: z
            .enum([first, ...rest])
            .optional()
            // A language the site doesn't have searches English rather than failing the call.
            .catch('en')
            .describe(
                `The language the user is writing in. Pass it whenever you know it, so results come from the documentation in that language. Defaults to "${defaultLanguage}".`
            ),
    };
}

function variantArgument({
    variants,
    endpointVariant,
    defaultVariant,
}: {
    variants: SiteSpace[];
    endpointVariant: SiteSpace;
    defaultVariant: string | undefined;
}) {
    const titles = new Set(variants.map((variant) => variant.title));
    const [first, ...rest] = titles;
    if (!first) {
        return undefined;
    }

    const description = [
        'Search one variant of the documentation, such as a product version. Pass it whenever the user asks about a specific one.',
        'Parts of the documentation without this variant are still searched.',
        defaultVariant
            ? `Defaults to "${defaultVariant}", the variant of this server's URL.`
            : 'Defaults to every variant.',
    ];
    if (!defaultVariant && titles.has(endpointVariant.title)) {
        description.push(`The current variant is "${endpointVariant.title}".`);
    }
    // Titles can be translated: without their language, an agent could pick one in another language.
    const languages = getSiteSpaceLanguages(variants);
    if (languages.length > 1) {
        const titlesByLanguage = languages.map((language) => {
            const inLanguage = variants.filter((variant) => getLanguage(variant) === language);
            const quoted = new Set(inLanguage.map((variant) => `"${variant.title}"`));
            return `${language}: ${[...quoted].join(', ')}`;
        });
        description.push(`Variants by language: ${titlesByLanguage.join('; ')}.`);
    }

    return {
        variant: z
            .enum([first, ...rest])
            .optional()
            .describe(description.join(' ')),
    };
}

/**
 * Search scope covering the site spaces in one language and, in the sections that have it, one variant.
 */
function getSearchScope({
    structure,
    language,
    variant,
    defaultVariant,
}: {
    structure: SiteStructure;
    language: string;
    variant: string | undefined;
    defaultVariant: string | undefined;
}): SearchSiteContentScope {
    const siteSpaces = getVariantsBySection(structure).flatMap((variants) => {
        if (variant !== undefined) {
            const matching = variants.filter((siteSpace) => siteSpace.title === variant);
            return getVariantsInLanguage(matching.length > 0 ? matching : variants, language);
        }

        const inLanguage = getVariantsInLanguage(variants, language);
        if (defaultVariant !== undefined) {
            const matching = inLanguage.filter((siteSpace) => siteSpace.title === defaultVariant);
            if (matching.length > 0) {
                return matching;
            }
        }

        return inLanguage;
    });

    if (siteSpaces.length === listAllSiteSpaces(structure).length) {
        return { mode: 'all' };
    }

    return { mode: 'specific', siteSpaceIds: siteSpaces.map((siteSpace) => siteSpace.id) };
}

function getVariantsBySection(structure: SiteStructure): SiteSpace[][] {
    return structure.type === 'sections'
        ? getSiteStructureSections(structure, { ignoreGroups: true }).map(
              (section) => section.siteSpaces
          )
        : [structure.structure];
}

// A section with one site space per language only has translations, which `language` covers.
function listVariants(structure: SiteStructure): SiteSpace[] {
    return getVariantsBySection(structure)
        .filter((variants) => variants.length > getSiteSpaceLanguages(variants).length)
        .flat();
}

/**
 * The variants of a section in the given language, or in its default variant's language if it has none.
 */
function getVariantsInLanguage(variants: SiteSpace[], language: string): SiteSpace[] {
    const matching = variants.filter((variant) => getLanguage(variant) === language);
    if (matching.length > 0) {
        return matching;
    }

    const fallback = variants.find((variant) => variant.default) ?? variants[0];
    return variants.filter((variant) => fallback && getLanguage(variant) === getLanguage(fallback));
}

function getLanguage(siteSpace: SiteSpace): string {
    return normalizeLanguage(siteSpace.space.language);
}

function joinTitles(items: { title: string }[]): string {
    return items.map(({ title }) => title).join(' › ');
}

/**
 * Erase a tool's argument shape so differently-shaped tools can share one array.
 */
function defineTool<Args extends ZodRawShape>(tool: SiteMcpTool<Args>): SiteMcpTool {
    return tool as SiteMcpTool;
}

/**
 * Fire-and-forget insights tracking for the MCP endpoint. A tracking failure (e.g. a 422 from the
 * insights API) must never reject into the request lifecycle, or it surfaces as an MCP transport error.
 */
export function trackMcpEvent(args: Parameters<typeof trackServerInsightsEvents>[0]) {
    waitUntil(
        trackServerInsightsEvents(args).catch((error) => {
            console.error('Failed to track MCP insights event:', error);
        })
    );
}

/**
 * Register tools on the MCP server. Only used by the transport: the server card reads the same
 * definitions without registering anything.
 */
export function registerSiteMcpTools(
    server: McpServer,
    tools: SiteMcpTool[],
    options: {
        /**
         * Called when a tool runs, after the server has matched its name and validated its
         * arguments.
         */
        onToolCall?: () => void;
    } = {}
) {
    const { onToolCall } = options;

    for (const tool of tools) {
        const handler: SiteMcpTool['handler'] = (...args) => {
            onToolCall?.();
            return tool.handler(...args);
        };
        server.tool(tool.name, tool.description, tool.inputSchema, tool.annotations, handler);
    }
}
