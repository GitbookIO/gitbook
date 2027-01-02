import assertNever from 'assert-never';
import type React from 'react';

import type {
    ContentRef,
    ContentRefGitPage,
    JSONDocument,
    RevisionFile,
    RevisionPageDocument,
    RevisionReusableContent,
    SiteSection,
    SiteSpace,
    SiteStructure,
    Space,
    TranslationLanguage,
} from '@gitbook/api';
import { IconsProvider } from '@gitbook/icons';
import {
    isOrganizationIconName,
    type OrganizationIconName,
} from '@gitbook/icons/organizationIcons';
import type { Filesystem } from '@gitbook/openapi-parser';

import { getGitBookAppHref } from './app';
import { getBlockById, getBlockTitle } from './document';
import { getFileURL } from './file-proxy';
import {
    findGitPageSpace,
    findPageByGitPath,
    formatGitPageRef,
    getGitSyncDirectory,
    parseGitPageRef,
} from './gitPage';
import { resolveFirstDocument, resolvePageId } from './pages';
import {
    findSiteSpaceBy,
    getFallbackSiteSpacePath,
    getLinkerForSiteSpace,
    getLocalizedTitle,
    listAllSiteSpaces,
} from './sites';
import { getRevisionTags, resolveTag } from './tags';
import type { ClassValue } from './tailwind';
import { filterOutNullable } from './typescript';
import { checkIsExternalURL } from './urls';
import { PageIcon } from '@/components/PageIcon';
import { isExternalLink } from '@/components/utils/link';
import {
    type GitBookAnyContext,
    type GitBookSiteContext,
    type GitBookSpaceContext,
    fetchSpaceContextByIds,
} from '@/lib/context';
import {
    getDataOrNull,
    getPageDocument,
    getRevisionFile,
    getRevisionReusableContent,
    ignoreDataThrownError,
} from '@/lib/data';
import { getInlineIconSources } from '@/lib/icons/inline';
import { type GitBookLinker, createLinker, linkerWithAbsoluteURLs } from '@/lib/links';

// The spaces of each site with the repository directory they own.
const siteGitPageSpaces = new WeakMap<SiteStructure, { id: string; directory: string | null }[]>();

export interface ResolvedContentRef {
    /** Effective destination when a Git page or OpenAPI operation ref resolves to a site page. */
    resolvedRef?: ContentRef;
    /** Text to render in the content ref */
    text: string;
    /** Additional sub text to render in the content ref */
    subText?: string;
    /** Icon associated with it */
    icon?: React.ReactNode;
    /** Emoji associated with the reference */
    emoji?: string;
    /** The content ref's ancestors */
    ancestors?: { icon?: React.ReactNode; label: string; href?: string }[];
    /** Names of the organization icons that `icon` and `ancestors` render */
    organizationIcons?: OrganizationIconName[];
    /** URL to open for the content ref */
    href: string;
    /**
     * URL to load the content ref as an image from. The image resizer loads it without the
     * visitor's session, so a file keeps its storage URL where `href` needs the session.
     */
    imageURL: string;
    /** True if the content ref is active */
    active: boolean;
    /** True if the content ref is a URL outside the spaces of the site */
    external?: boolean;
    /** File, if the reference is a file */
    file?: RevisionFile;
    /** Page document resolved from the content ref */
    page?: RevisionPageDocument;
    /** Resolved reusable content, if the ref points to reusable content on a revision. Also contains the space and revision used for resolution. */
    reusableContent?: {
        context: GitBookSpaceContext;
        revisionReusableContent: RevisionReusableContent;
    };
    /**
     * Space that the content ref belongs to (if applicable).
     */
    space?: Space;
    /** Resolved OpenAPI spec, if the reference is an OpenAPI spec. */
    openapi?: {
        /** OpenAPI spec filesystem. */
        filesystem: Filesystem;
        /** Public URL of the OpenAPI spec */
        publicURL: string | null;
    };
}

type ContentRefTarget = Omit<ResolvedContentRef, 'imageURL'>;

export interface ResolveContentRefOptions {
    /**
     * Should the content ref be rendered as text.
     * @default false
     */
    resolveAnchorText?: boolean;

    /**
     * Styles to apply to the icon.
     */
    iconStyle?: ClassValue;
}

/**
 * Resolve a content reference from within a document.
 * It wraps the normal resolution of content refs, to handle parts of the document
 * that have been composed of reusable blocks from spaces outside the current site,
 * and leverage the meta token to resolve them.
 */
export async function resolveContentRefInDocument(
    document: JSONDocument,
    contentRef: ContentRef,
    context: GitBookAnyContext,
    options: ResolveContentRefOptions = {}
): Promise<ResolvedContentRef | null> {
    if (isContentRefInDifferentSpace(contentRef, context)) {
        const withinSite = !!getBestTargetSpaceFromSite(context, contentRef.space);
        if (!withinSite) {
            // When the content ref points to some content outside the current site,
            // we use the potentially provided token to resolve the content ref in the target space.
            // This is the case when the document is composed of reusable blocks from spaces outside the current site.
            const token = document.meta?.token;
            if (token) {
                const dataFetch = context.dataFetcher.withToken({ apiToken: token });
                return resolveContentRef(
                    contentRef,
                    {
                        ...context,
                        dataFetcher: dataFetch,
                    },
                    options
                );
            }
        }
    }

    return resolveContentRef(contentRef, context, options);
}

/**
 * Resolve a content reference to be rendered.
 */
export async function resolveContentRef(
    contentRef: ContentRef,
    context: GitBookAnyContext,
    options: ResolveContentRefOptions = {}
): Promise<ResolvedContentRef | null> {
    const resolved = await resolveContentRefTarget(contentRef, context, options);
    return resolved && withImageURL(resolved);
}

function withImageURL(resolved: ContentRefTarget): ResolvedContentRef {
    return { ...resolved, imageURL: resolved.file?.downloadURL ?? resolved.href };
}

async function resolveContentRefTarget(
    contentRef: ContentRef,
    context: GitBookAnyContext,
    options: ResolveContentRefOptions
): Promise<ContentRefTarget | null> {
    const { resolveAnchorText = false, iconStyle } = options;
    const { linker, dataFetcher, space, revision } = context;

    const activePage = 'page' in context ? context.page : undefined;

    switch (contentRef.kind) {
        case 'url': {
            const site = 'site' in context ? context.site : null;
            return {
                href: contentRef.url,
                text: contentRef.url,
                active: false,
                // Every space of the site lives under its URL, or under its proxy origin.
                external: isExternalLink(
                    contentRef.url,
                    site?.proxy ? `https://${site.proxy.origin}` : (site?.urls.published ?? null)
                ),
            };
        }

        case 'file': {
            if (isContentRefInDifferentSpace(contentRef, context)) {
                return resolveContentRefInSpace(contentRef.space, context, contentRef, options);
            }

            const file = getRevisionFile({ revision, fileId: contentRef.file });
            if (file) {
                return {
                    href: await getFileURL(context, file),
                    text: file.name,
                    active: false,
                    file,
                    space,
                };
            }
            return null;
        }

        case 'anchor':
        case 'page': {
            if (isContentRefInDifferentSpace(contentRef, context)) {
                let contextWithoutPage: GitBookAnyContext = context;
                if ('page' in contextWithoutPage) {
                    // We need to remove the page from the context to avoid issues when resolving the content ref in the target space.
                    // The problem happens when the same page exists in the target space (i.e. a duplicate space), it then contaminates the resolution because it looks like the page is already resolved
                    // while it is not the case as it is a different page with the same id in another space.
                    const { page, ...rest } = contextWithoutPage;
                    contextWithoutPage = rest;
                }
                return resolveContentRefInSpace(
                    contentRef.space,
                    contextWithoutPage,
                    contentRef,
                    options
                );
            }

            const resolvePageResult =
                !contentRef.page || contentRef.page === activePage?.id
                    ? activePage
                        ? { page: activePage, ancestors: [] }
                        : undefined
                    : resolvePageId(revision.pages, contentRef.page);

            const page = resolvePageResult?.page;
            const ancestors =
                resolvePageResult?.ancestors.map((ancestor) => ({
                    label: ancestor.linkTitle || ancestor.title,
                    icon:
                        ancestor.emoji || ancestor.icon ? (
                            <PageIcon
                                page={{ emoji: ancestor.emoji, icon: ancestor.icon }}
                                style={iconStyle}
                            />
                        ) : null,
                    // A group's own URL redirects to its first document, so link straight to it.
                    href: linker.toPathForPage({
                        page:
                            ancestor.type === 'group'
                                ? (resolveFirstDocument([ancestor], [])?.page ?? ancestor)
                                : ancestor,
                        pages: revision.pages,
                    }),
                })) ?? [];
            if (!page) {
                return null;
            }

            const anchor = contentRef.kind === 'page' ? undefined : contentRef.anchor;
            const isCurrentPage = page.id === activePage?.id;

            let text = '';
            let icon: React.ReactNode | undefined = undefined;
            let emoji: string | undefined = undefined;
            const href = linker.toPathForPage({ page, pages: revision.pages, anchor });

            // Compute the text to display for the link
            if (anchor) {
                text = page.linkTitle || page.title;
                ancestors.push({
                    label: page.linkTitle || page.title,
                    icon: <PageIcon page={page} style={iconStyle} />,
                    href,
                });

                if (resolveAnchorText) {
                    const document = await getPageDocument(context, page);
                    if (document) {
                        const block = getBlockById(document, anchor);
                        if (block) {
                            text = getBlockTitle(block);
                        }
                    }
                }
            } else {
                const parentPage = (resolvePageResult?.ancestors || []).slice(-1).pop();
                // When the looked up ref was a page group we use the page group to resolve title and icon.
                // Otherwise use the resolved page title and icon.
                const pageOrGroup =
                    parentPage && contentRef.page === parentPage.id && parentPage.type === 'group'
                        ? parentPage
                        : page;
                text = pageOrGroup.linkTitle || pageOrGroup.title;
                emoji = isCurrentPage ? undefined : page.emoji;
                icon = <PageIcon page={pageOrGroup} style={iconStyle} />;
            }

            return {
                href,
                text,
                subText: page.description,
                ancestors: ancestors,
                organizationIcons: [page, ...(resolvePageResult?.ancestors ?? [])]
                    .map((entry) => entry.icon ?? '')
                    .filter(isOrganizationIconName),
                emoji,
                icon,
                page,
                active: !anchor && page.id === activePage?.id,
                space,
            };
        }

        case 'space': {
            const targetSpace = !isContentRefInDifferentSpace(contentRef, context)
                ? {
                      space: context.space,
                      siteSpace: 'siteSpace' in context ? context.siteSpace : null,
                      siteSection:
                          'sections' in context ? (context.sections?.current ?? null) : null,
                  }
                : await getBestTargetSpace(context, contentRef.space);

            if (!targetSpace) {
                return null;
            }

            const sectionLabel = getSpaceRefSectionLabel(targetSpace, context.locale);

            return {
                href:
                    targetSpace.siteSpace?.urls.published ??
                    targetSpace.space.urls.published ??
                    targetSpace.space.urls.app,
                text: getSpaceRefText(targetSpace, context.locale),
                ancestors: sectionLabel ? [{ label: sectionLabel }] : undefined,
                active: contentRef.space === space.id,
            };
        }

        case 'user': {
            const user = await getDataOrNull(dataFetcher.getUserById(contentRef.user));
            if (user) {
                return {
                    href: `mailto:${user.email}`,
                    text: user.displayName ?? user.email,
                    active: false,
                };
            }
            return null;
        }

        case 'collection': {
            return {
                href: getGitBookAppHref('/home'),
                text: 'collection',
                active: false,
            };
        }

        // TODO-DEREF: Remove this once we have rolled out the new reusable content deref in the API.
        case 'reusable-content': {
            console.error(
                'Reusable content should be handled at the API level, this should not be called'
            );

            // Figure out which space and revision the reusable content is in.
            const container = await (async () => {
                // without a space on the content ref, or if the space is the same as the current one, we can use the current revision.
                if (!isContentRefInDifferentSpace(contentRef, context)) {
                    return context;
                }

                // References inside reusable content from a different space need to resolve in the parent space.
                // Create a context and a linker that ensures links are resolved with the correct parent, and are kept absolute.
                const ctx = await createContextForSpace(contentRef.space, context);
                if (!ctx) {
                    return null;
                }

                return ctx.spaceContext;
            })();

            if (!container) {
                return null;
            }

            const reusableContent = getRevisionReusableContent({
                revision: container.revision,
                reusableContentId: contentRef.reusableContent,
            });

            if (!reusableContent) {
                return null;
            }

            return {
                href: getGitBookAppHref(
                    `/s/${container.space.id}/~/reusable/${reusableContent.id}`
                ),
                text: reusableContent.title,
                active: false,
                reusableContent: {
                    context: container,
                    revisionReusableContent: reusableContent,
                },
            };
        }

        case 'openapi': {
            // @ts-expect-error -- `operation` isn't in the pinned @gitbook/api yet; remove when bumping it.
            const operation: string | undefined = contentRef.operation;
            if (operation) {
                // Only a site has pages describing the operations of a spec.
                return 'site' in context
                    ? resolveOpenAPIOperationRef({
                          slug: contentRef.spec,
                          operation,
                          context,
                          options,
                      })
                    : null;
            }

            const openAPISpecVersionContent = await getDataOrNull(
                dataFetcher.getLatestOpenAPISpecVersionContent({
                    organizationId: context.organizationId,
                    slug: contentRef.spec,
                    ...(contentRef.version !== undefined ? { version: contentRef.version } : {}),
                })
            );

            if (!openAPISpecVersionContent) {
                return null;
            }
            return {
                href: openAPISpecVersionContent.urls.source,
                text: contentRef.spec,
                active: false,
                openapi: {
                    filesystem: openAPISpecVersionContent.filesystem as Filesystem,
                    publicURL: openAPISpecVersionContent.urls.public,
                },
            };
        }

        case 'tag': {
            if (isContentRefInDifferentSpace(contentRef, context)) {
                return resolveContentRefInSpace(contentRef.space, context, contentRef, options);
            }

            const tag = resolveTag(contentRef.tag, getRevisionTags(revision));
            if (!tag) {
                return null;
            }

            return {
                href: linker.toPathInSpace(''),
                text: tag.label,
                active: false,
                space,
            };
        }

        case 'git-page': {
            // Only the spaces of a site own repository paths.
            return 'site' in context ? resolveGitPageRef(contentRef, context, options) : null;
        }

        default:
            assertNever(contentRef);
    }
}

/**
 * Return true if a content ref points to another space than the current one.
 */
export function isContentRefInDifferentSpace<Ref extends ContentRef>(
    contentRef: Ref,
    context: GitBookAnyContext
): contentRef is Ref & { space: string } {
    return 'space' in contentRef && !!contentRef.space && contentRef.space !== context.space.id;
}

/**
 * Fallback to resolve a content ref.
 * Called if we can't resolve the content ref to have a potential fallback to display to the
 * user instead of not found.
 */
export function resolveContentRefFallback(contentRef: ContentRef): ResolvedContentRef | null {
    if ('space' in contentRef && contentRef.space) {
        return withImageURL({
            href: getGitBookAppHref(`/s/${contentRef.space}`),
            text: 'space',
            active: false,
        });
    }
    return null;
}

/**
 * This function is used to get the best possible target space while resolving a content ref.
 * It will try to return the space in the site context if it exists to avoid cross-site links.
 */
async function getBestTargetSpace(
    context: GitBookAnyContext,
    spaceId: string
): Promise<
    { space: Space; siteSpace: SiteSpace | null; siteSection: SiteSection | null } | undefined
> {
    // In the context of sites, we try to find our target space in the site structure.
    // because the url of this space will be in the same site.
    const inSite = getBestTargetSpaceFromSite(context, spaceId);
    if (inSite) {
        return inSite;
    }

    const { dataFetcher } = context;
    const fetchedSpace = await getDataOrNull(
        dataFetcher.getSpace({
            spaceId,
            shareKey: context?.shareKey,
        }),
        [404, 403]
    );

    // Else we try return the fetched space from the API.
    return fetchedSpace ? { space: fetchedSpace, siteSpace: null, siteSection: null } : undefined;
}

/**
 * Find the best target space for a content ref, from the current site.
 */
function getBestTargetSpaceFromSite(
    context: GitBookAnyContext,
    spaceId: string
): { space: Space; siteSpace: SiteSpace | null; siteSection: SiteSection | null } | undefined {
    if ('site' in context) {
        const found = findSiteSpaceBy(
            context.structure,
            (siteSpace) => siteSpace.space.id === spaceId
        );
        if (found) {
            return {
                space: found.siteSpace.space,
                siteSpace: found.siteSpace,
                siteSection: found.siteSection,
            };
        }
    }

    return undefined;
}

/**
 * Resolve the text to show for a direct link to a space: the site-space (variant)
 * title when available, otherwise the raw space title.
 */
function getSpaceRefText(
    targetSpace: { space: Space; siteSpace: SiteSpace | null; siteSection: SiteSection | null },
    currentLanguage: TranslationLanguage | undefined
): string {
    if (targetSpace.siteSpace) {
        return getLocalizedTitle(targetSpace.siteSpace, currentLanguage);
    }
    return targetSpace.space.title;
}

/**
 * Section title for a space link breadcrumb (e.g. link preview tooltips), when the
 * target space belongs to a site section.
 */
function getSpaceRefSectionLabel(
    targetSpace: { space: Space; siteSpace: SiteSpace | null; siteSection: SiteSection | null },
    currentLanguage: TranslationLanguage | undefined
): string | null {
    if (targetSpace.siteSection) {
        return getLocalizedTitle(targetSpace.siteSection, currentLanguage);
    }
    return null;
}

/**
 * Ancestors to attach to a resolved content ref. Page/anchor links identify their
 * containing section instead of repeating the target variant.
 */
function resolvePageAncestors(
    context: GitBookAnyContext,
    contentRef: ContentRef,
    foundSiteSpace: ReturnType<typeof findSiteSpaceBy>,
    ctx: { spaceContext: GitBookSpaceContext; baseURL: URL }
): { label: string; href?: string }[] {
    const isPageOrAnchorRef = contentRef.kind === 'page' || contentRef.kind === 'anchor';

    if (isPageOrAnchorRef && foundSiteSpace?.siteSection) {
        return [
            ...(foundSiteSpace.siteSectionGroups ?? []).map((group) => ({
                label: getLocalizedTitle(group, context.locale),
            })),
            {
                label: getLocalizedTitle(foundSiteSpace.siteSection, context.locale),
                href: ctx.baseURL.toString(),
            },
        ];
    }

    if (foundSiteSpace?.siteSpace) {
        return [
            {
                label: getLocalizedTitle(foundSiteSpace.siteSpace, context.locale),
                href: ctx.baseURL.toString(),
            },
        ];
    }

    return [{ label: ctx.spaceContext.space.title, href: ctx.baseURL.toString() }];
}

async function resolveContentRefInSpace(
    spaceId: string,
    context: GitBookAnyContext,
    contentRef: ContentRef,
    options: ResolveContentRefOptions = {}
) {
    try {
        const ctx = await createContextForSpace(spaceId, {
            ...context,
            shareKey: (() => {
                // If the space is found in the current site, we use the current share key to generate links.
                if ('site' in context) {
                    return findSiteSpaceBy(
                        context.structure,
                        (siteSpace) => siteSpace.space.id === spaceId
                    )
                        ? context.shareKey
                        : undefined;
                }

                return context.space.id === spaceId ? context.shareKey : undefined;
            })(),
        });

        if (!ctx) {
            return null;
        }

        const resolved = await resolveContentRefWithIcons(contentRef, ctx.spaceContext, options);

        if (!resolved) {
            return null;
        }

        const foundSiteSpace =
            'site' in context
                ? findSiteSpaceBy(context.structure, (siteSpace) => siteSpace.space.id === spaceId)
                : null;

        const ancestors = resolvePageAncestors(context, contentRef, foundSiteSpace, ctx);

        // Prefer the variant title when available, then the section title, then fallback to the space title for non-page refs.
        const ancestorLabel = (() => {
            if ('site' in context) {
                if (foundSiteSpace?.siteSpace) {
                    return getLocalizedTitle(foundSiteSpace.siteSpace, context.locale);
                }
                if (foundSiteSpace?.siteSection) {
                    return getLocalizedTitle(foundSiteSpace.siteSection, context.locale);
                }
                return ctx.spaceContext.space.title;
            }

            return ctx.spaceContext.space.title;
        })();

        return {
            ...resolved,
            ancestors: [
                ...(contentRef.kind === 'page' || contentRef.kind === 'anchor'
                    ? ancestors
                    : [{ label: ancestorLabel, href: ctx.baseURL.toString() }]),
                ...(resolved.ancestors ?? []),
            ].filter(filterOutNullable),
        };
    } catch (error) {
        console.warn(`Error resolving content ref in space ${spaceId}:`, error);
        return null;
    }
}

/**
 * Resolve a content reference with the context of another space. It provides the organization icons
 * of the target, as the layout only provides those of the current space.
 */
async function resolveContentRefWithIcons(
    contentRef: ContentRef,
    context: GitBookSpaceContext,
    options: ResolveContentRefOptions
): Promise<ResolvedContentRef | null> {
    const resolved = await resolveContentRef(contentRef, context, options);
    if (!resolved?.organizationIcons?.length) {
        return resolved;
    }

    const iconSources = await getInlineIconSources(
        context,
        resolved.organizationIcons.map((icon) => ({ icon }))
    );
    const provide = (icon: React.ReactNode) =>
        icon ? <IconsProvider iconSources={iconSources}>{icon}</IconsProvider> : icon;

    return {
        ...resolved,
        icon: provide(resolved.icon),
        ancestors: resolved.ancestors?.map((ancestor) => ({
            ...ancestor,
            icon: provide(ancestor.icon),
        })),
    };
}

/**
 * Resolve a Git page ref to the page of the site space owning its path.
 */
async function resolveGitPageRef(
    ref: ContentRefGitPage,
    context: GitBookSiteContext,
    options: ResolveContentRefOptions
): Promise<ResolvedContentRef | null> {
    let spaces = siteGitPageSpaces.get(context.structure);
    if (!spaces) {
        spaces = listAllSiteSpaces(context.structure)
            .filter((siteSpace) => !siteSpace.draft)
            .map((siteSpace) => ({
                id: siteSpace.space.id,
                directory: getGitSyncDirectory(siteSpace.space),
            }));
        siteGitPageSpaces.set(context.structure, spaces);
    }

    const space = findGitPageSpace(ref.path, spaces);
    if (!space) {
        return null;
    }

    try {
        // Without the current page, which a page of the target space can share its id with
        // (e.g. a duplicated space).
        const { page: _page, ...contextWithoutPage } = context as GitBookSiteContext & {
            page?: unknown;
        };
        const targetContext = await createContextForSpace(space.id, contextWithoutPage, true);
        const page =
            targetContext && findPageByGitPath(targetContext.spaceContext.revision.pages, ref.path);
        if (page?.type !== 'document' || !targetContext) {
            return null;
        }
        const resolvedRef: ContentRef = ref.anchor
            ? { kind: 'anchor', space: space.id, page: page.id, anchor: ref.anchor }
            : { kind: 'page', space: space.id, page: page.id };
        const resolved = await resolveContentRefWithIcons(
            resolvedRef,
            targetContext.spaceContext,
            options
        );
        if (!resolved) {
            return null;
        }
        const foundSiteSpace = findSiteSpaceBy(
            context.structure,
            (entry) => entry.space.id === space.id
        );
        return {
            ...resolved,
            resolvedRef,
            ancestors: [
                ...resolvePageAncestors(context, resolvedRef, foundSiteSpace, targetContext),
                ...(resolved.ancestors ?? []),
            ],
        };
    } catch {
        // An unavailable or forbidden target must not prevent rendering the source page.
        return null;
    }
}

/**
 * Resolve a link to an operation of an OpenAPI spec to the generated page that describes it.
 */
async function resolveOpenAPIOperationRef({
    slug,
    operation,
    context,
    options,
}: {
    slug: string;
    operation: string;
    context: GitBookSiteContext;
    options: ResolveContentRefOptions;
}): Promise<ResolvedContentRef | null> {
    const operationPage = await getDataOrNull(
        context.dataFetcher.getOpenAPIOperationPage({
            organizationId: context.organizationId,
            siteId: context.site.id,
            slug,
            operation,
            spaceId: context.space.id,
        }),
        [404, 403]
    );
    if (!operationPage) {
        return null;
    }
    const resolved = await resolveContentRef(operationPage.ref, context, options);
    return resolved && { ...resolved, resolvedRef: operationPage.ref };
}

/**
 * Create a new context for a specific spaceId.
 *
 * As the resolved space may not be the same as the given spaceId, this function also
 * returns the new space context and the base URL used for the linker.
 */
async function createContextForSpace(
    spaceId: string,
    context: GitBookAnyContext,
    revisionMetadata = false
): Promise<{
    spaceContext: GitBookSpaceContext;
    baseURL: URL;
} | null> {
    const [spaceContext, bestTargetSpace] = await Promise.all([
        ignoreDataThrownError(
            fetchSpaceContextByIds(context, {
                space: spaceId,
                shareKey: context?.shareKey,
                changeRequest: undefined,
                revision: undefined,
                revisionMetadata,
            })
        ),
        getBestTargetSpace(context, spaceId),
    ]);
    if (!spaceContext) {
        return null;
    }

    const space = bestTargetSpace?.space ?? spaceContext.space;

    let linker: GitBookLinker;

    // Resolve URLs relative to the space.
    const baseURL = new URL(
        bestTargetSpace?.siteSpace?.urls.published ?? space.urls.published ?? space.urls.app
    );

    if (bestTargetSpace?.siteSpace && 'site' in context) {
        // If we found the space ID in the current site context, we can resolve links relative to it in the site.
        linker = getLinkerForSiteSpace(
            context.linker.withOtherSiteSpace({
                spaceBasePath: getFallbackSiteSpacePath(context, bestTargetSpace.siteSpace),
            }),
            bestTargetSpace.siteSpace,
            spaceContext.revision.pages
        );
    } else {
        // Otherwise we generate absolute URLs as we are pointing to a different site.
        linker = linkerWithAbsoluteURLs(
            createLinker({
                host: baseURL.host,
                spaceBasePath: baseURL.pathname,
                siteBasePath: baseURL.pathname,
            })
        );
    }

    return {
        spaceContext: {
            ...spaceContext,
            linker,
        },
        baseURL,
    };
}

/**
 * When the API outputs markdown with `format.markdown.refs: stable`, the content refs are formatted this way.
 */
export function resolveStringContentRef(src: string): ContentRef | null {
    for (const resolver of Object.values(RESOLVERS)) {
        const ref = resolver.resolve(src);
        if (ref) {
            return ref;
        }
    }

    return null;
}

/** Strip the origin from an absolute URL, as content refs are resolved on the path only. */
export function toContentRefPath(src: string): string {
    if (!URL.canParse(src)) {
        return src;
    }

    const parsed = new URL(src);
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

const RESOLVERS: {
    [kind in ContentRef['kind']]: {
        resolve: (src: string) => Extract<ContentRef, { kind: kind }> | null;
        format: (ref: Extract<ContentRef, { kind: kind }>) => string;
    };
} = {
    url: {
        resolve: (src) => {
            if (checkIsExternalURL(src)) {
                return { kind: 'url', url: src };
            }
            return null;
        },
        format: (ref) => {
            return ref.url;
        },
    },

    page: {
        resolve: (src) => {
            const match = src.match(/^(\/spaces\/([\w-]+))?\/pages\/([\w-]+)$/);
            if (match?.[3]) {
                return {
                    kind: 'page',
                    ...(match[2] ? { space: match[2] } : {}),
                    page: match[3],
                };
            }

            return null;
        },
        format: (ref) => {
            const pagePath = `/pages/${ref.page}`;
            if (ref.space) {
                return `/spaces/${ref.space}${pagePath}`;
            }
            return pagePath;
        },
    },

    anchor: {
        resolve: (src) => {
            if (src.startsWith('#')) {
                return {
                    kind: 'anchor',
                    anchor: src.slice(1),
                };
            }

            const match = src.match(/^((\/spaces\/([\w-]+))?\/pages\/([\w-]+))?#([\w-]+)$/);
            if (match?.[5]) {
                return {
                    kind: 'anchor',
                    ...(match[3] ? { space: match[3] } : {}),
                    ...(match[4] ? { page: match[4] } : {}),
                    anchor: match[5],
                };
            }

            return null;
        },
        format: (ref) => {
            const anchorPath = `#${ref.anchor}`;
            if (!ref.page) {
                return anchorPath;
            }
            if (ref.space && ref.page) {
                return `/spaces/${ref.space}/pages/${ref.page}${anchorPath}`;
            }
            return `/pages/${ref.page}${anchorPath}`;
        },
    },

    file: {
        resolve: (src) => {
            const match = src.match(/^(\/spaces\/([\w-]+))?\/files\/([\w-]+)$/);
            if (match?.[3]) {
                return {
                    kind: 'file',
                    file: match[3],
                    ...(match[2] ? { space: match[2] } : {}),
                };
            }

            return null;
        },
        format: (ref) => {
            const filePath = `/files/${ref.file}`;
            if (ref.space) {
                return `/spaces/${ref.space}${filePath}`;
            }
            return filePath;
        },
    },

    space: {
        resolve: (src) => {
            const match = src.match(/^\/spaces\/([\w-]+)$/);
            if (match?.[1]) {
                return {
                    kind: 'space',
                    space: match[1],
                };
            }

            return null;
        },
        format: (ref) => `/spaces/${ref.space}`,
    },

    collection: {
        resolve: (src) => {
            const match = src.match(/^\/collections\/([\w-]+)$/);
            if (match?.[1]) {
                return {
                    kind: 'collection',
                    collection: match[1],
                };
            }

            return null;
        },
        format: (ref) => `/collections/${ref.collection}`,
    },

    user: {
        resolve: (src) => {
            const match = src.match(/^\/users\/([\w-]+)$/);
            if (match?.[1]) {
                return {
                    kind: 'user',
                    user: match[1],
                };
            }

            return null;
        },
        format: (ref) => `/users/${ref.user}`,
    },

    'reusable-content': {
        resolve: (src) => {
            const match = src.match(/^(\/spaces\/([\w-]+))?\/reusable-content\/([\w-]+)$/);
            if (match?.[3]) {
                return {
                    kind: 'reusable-content',
                    ...(match[2] ? { space: match[2] } : {}),
                    reusableContent: match[3],
                };
            }

            return null;
        },
        format: (ref) => {
            const reusableContentPath = `/reusable-content/${ref.reusableContent}`;
            if (ref.space) {
                return `/spaces/${ref.space}${reusableContentPath}`;
            }
            return reusableContentPath;
        },
    },

    tag: {
        resolve: (src) => {
            const match = src.match(/^(\/spaces\/([\w-]+))?\/tags\/([\w-]+)$/);
            if (match?.[3]) {
                return {
                    kind: 'tag',
                    ...(match[2] ? { space: match[2] } : {}),
                    tag: match[3],
                };
            }

            return null;
        },
        format: (ref) => {
            const tagPath = `/tags/${ref.tag}`;
            if (ref.space) {
                return `/spaces/${ref.space}${tagPath}`;
            }
            return tagPath;
        },
    },

    openapi: {
        resolve: (src) => {
            const match = src.match(/^\/openapi\/([^/#]+)(?:#(.+))?$/);
            if (!match?.[1]) {
                return null;
            }
            try {
                return {
                    kind: 'openapi',
                    spec: match[1],
                    ...(match[2] ? { operation: decodeURIComponent(match[2]) } : {}),
                };
            } catch {
                return null;
            }
        },
        format: (ref) => {
            // @ts-expect-error -- `operation` isn't in the pinned @gitbook/api yet; remove when bumping it.
            const operation: string | undefined = ref.operation;
            return `/openapi/${ref.spec}${operation ? `#${encodeURIComponent(operation)}` : ''}`;
        },
    },

    'git-page': {
        resolve: parseGitPageRef,
        format: formatGitPageRef,
    },
};
