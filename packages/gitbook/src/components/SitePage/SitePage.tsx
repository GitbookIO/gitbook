import type { Metadata, Viewport } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';

import {
    CustomizationDefaultThemeMode,
    CustomizationHeaderPreset,
    SiteInsightsDisplayContext,
    type RevisionPageDocument,
    type TranslationLanguage,
    type RevisionTag,
} from '@gitbook/api';
import { IconsProvider } from '@gitbook/icons';

import { PageContextProvider } from '../PageContext';
import {
    type PagePathParams,
    fetchPageData,
    getLowercasePathnameRedirect,
    getPathnameParam,
} from './fetch';
import { PageClientLayout } from './PageClientLayout';
import { SitePageSkeleton } from './SitePageSkeleton';
import { getPageFullTitle } from './title';
import { PaginatedUpdatesProvider } from '@/components/DocumentView/PaginatedUpdates';
import { UpdatesFilterProvider } from '@/components/DocumentView/UpdatesFilter';
import { UpdatesFilterScript } from '@/components/DocumentView/UpdatesFilterScript';
import { PageAside } from '@/components/PageAside';
import { PageBody, PageCover } from '@/components/PageBody';
import { getSpaceLanguage, toLanguageTag, tString } from '@/intl/server';
import type { GitBookSiteContext } from '@/lib/context';
import { getDataOrNull, getPageDocument } from '@/lib/data';
import {
    getContentInlineIconSourceRequests,
    getCustomizationIconStyle,
    getInlineIconSources,
} from '@/lib/icons/inline';
import { getResizedImageURL } from '@/lib/images';
import { getLogger } from '@/lib/logger';
import { getOpenAPIOperationPageDescription } from '@/lib/openapi/pageDescription';
import { type AncestorRevisionPage, getPagePath } from '@/lib/pages';
import { resolveContentRef } from '@/lib/references';
import { isPageIndexable, isSiteIndexable } from '@/lib/seo';
import {
    getSiteDescription,
    getSiteSpacePagePaths,
    resolveSiteSpaceCustomHomePage,
} from '@/lib/sites';
import { getPageStructuredData, serializeJSONLD } from '@/lib/structured-data';
import { getRevisionTags, resolveTag } from '@/lib/tags';
import { tcls } from '@/lib/tailwind';
import {
    generateUpdatesFilterCSS,
    getUpdatesPageRange,
    getUpdatesPaginationEligibility,
    paginateUpdatesDocument,
    getDocumentFilterableTags,
    updatesFilterStyleHref,
} from '@/lib/updates';
import { UPDATES_PAGE_SEARCH_PARAM } from '@/lib/updates-url';

export { getPageFullTitle } from './title';

export type SitePageProps = {
    context: GitBookSiteContext;
    pageParams: PagePathParams;
    updatesPage?: number;
};

type AlternateLinkSpace = {
    id: string;
    language: TranslationLanguage | undefined;
};

export type PageMetaLinks = {
    /**
     * The canonical URL for the page, if any.
     */
    canonical: string | null;
    /**
     * The alternate URLs for the page, if any.
     */
    alternates: {
        href: string;
        /**
         * Space the alternate link points to, if any.
         */
        space: AlternateLinkSpace | null;
    }[];
};

/**
 * Fetch and render a page.
 */
export async function SitePage(props: SitePageProps & { staticRoute: boolean }) {
    const resolved = await resolveSitePageTarget(props);
    if (!props.staticRoute && !props.updatesPage) {
        return (
            <Suspense fallback={<SitePageSkeleton />}>
                <SitePageContent
                    resolved={resolved}
                    staticRoute={props.staticRoute}
                    updatesPage={props.updatesPage}
                />
            </Suspense>
        );
    }

    return (
        <SitePageContent
            resolved={resolved}
            staticRoute={props.staticRoute}
            updatesPage={props.updatesPage}
        />
    );
}

async function SitePageContent(props: {
    resolved: ResolvedSitePageTarget;
    staticRoute: boolean;
    updatesPage?: number;
}) {
    const {
        context,
        page,
        ancestors,
        document,
        withFullPageCover,
        withPageFeedback,
        withSections,
        withTopHeader,
        pageMetaLinks,
        iconSources,
        filterableTags,
        pagination,
        updatesBaseHref,
    } = await loadSitePageContent(props.resolved, props.updatesPage);
    const headerOffset = { sectionsHeader: withSections, topHeader: withTopHeader };
    const filterableTagSlugs = filterableTags.map((tag) => tag.slug);
    let content = (
        <>
            {/* OpenAPI operation pages resolve their spec for the description: stream the page meanwhile. */}
            <Suspense fallback={null}>
                <SitePageStructuredData
                    context={context}
                    page={page}
                    ancestors={ancestors}
                    pageMetaLinks={pageMetaLinks}
                    updatesPage={props.updatesPage}
                />
            </Suspense>
            {/* Using `contents` makes the children of this div according to its parent — which keeps them in a single flex row with the TOC by default.
            If there's a page cover, we use `flex flex-col` to lay out the PageCover above the PageBody + PageAside instead. */}
            <div
                className={
                    withFullPageCover && page.cover ? 'relative flex grow flex-col' : 'contents'
                }
            >
                {withFullPageCover && page.cover ? (
                    <PageCover
                        as={page.layout.coverSize === 'background' ? 'background' : 'full'}
                        page={page}
                        cover={page.cover}
                        context={context}
                    />
                ) : null}

                <div
                    className={tcls(
                        withFullPageCover && page.cover ? 'flex grow flex-row' : 'contents',
                        withSections
                            ? '[--content-scroll-margin:calc(var(--spacing)*27)]'
                            : '[--content-scroll-margin:calc(var(--spacing)*16)]'
                    )}
                >
                    <PageAside
                        page={page}
                        document={document}
                        filterableTags={filterableTags}
                        withUpdatesPagination={Boolean(pagination)}
                        withHeaderOffset={headerOffset}
                        withFullPageCover={withFullPageCover}
                        withPageFeedback={withPageFeedback}
                        context={context}
                    />
                    <PageBody
                        context={context}
                        page={page}
                        ancestors={ancestors}
                        document={document}
                        withPageFeedback={withPageFeedback}
                        insightsDisplayContext={SiteInsightsDisplayContext.Site}
                        staticRoute={props.staticRoute}
                        updatesBaseHref={updatesBaseHref}
                    />
                </div>
                <PageClientLayout pageMetaLinks={pageMetaLinks} />
            </div>
        </>
    );

    if (pagination) {
        content = (
            <PaginatedUpdatesProvider
                key={`${context.space.id}/${context.revisionId}/${page.id}/${pagination.page}`}
                pageId={page.id}
                revisionId={context.revisionId}
                isEmbeddable={false}
                tagSlugs={filterableTagSlugs}
                initialPagination={pagination}
            >
                <UpdatesFilterStyle tagSlugs={filterableTagSlugs} />
                {content}
            </PaginatedUpdatesProvider>
        );
    } else if (filterableTagSlugs.length > 0) {
        content = (
            <UpdatesFilterProvider tagSlugs={filterableTagSlugs}>
                <UpdatesFilterScript tagSlugs={filterableTagSlugs} />
                <UpdatesFilterStyle tagSlugs={filterableTagSlugs} />
                {content}
            </UpdatesFilterProvider>
        );
    }

    return (
        <IconsProvider iconSources={iconSources}>
            <PageContextProvider pageId={page.id} spaceId={context.space.id} title={page.title}>
                {content}
            </PageContextProvider>
        </IconsProvider>
    );
}

/**
 * Stylesheet that resolves which `updates` entries the active `?tag=` filter shows, purely in CSS
 * (see generateUpdatesFilterCSS). Byte-identical for every visitor, so it has no cache impact.
 */
function UpdatesFilterStyle({ tagSlugs }: { tagSlugs: string[] }) {
    const css = generateUpdatesFilterCSS(tagSlugs);
    if (!css) {
        return null;
    }
    return (
        <style href={updatesFilterStyleHref(tagSlugs)} precedence="high">
            {css}
        </style>
    );
}

export async function generateSitePageViewport(context: GitBookSiteContext): Promise<Viewport> {
    const { customization } = context;

    return {
        colorScheme: customization.themes.toggeable
            ? customization.themes.default === CustomizationDefaultThemeMode.Dark
                ? 'dark light'
                : 'light dark'
            : customization.themes.default === CustomizationDefaultThemeMode.Dark
              ? 'dark'
              : customization.themes.default === CustomizationDefaultThemeMode.Light
                ? 'light'
                : 'light dark', // 'system' → let browser decide based on OS preference
    };
}

export async function generateSitePageMetadata(props: SitePageProps): Promise<Metadata> {
    const { context, pageTarget, pageMetaLinks } = await getPageDataWithFallback({
        context: props.context,
        pagePathParams: props.pageParams,
    });

    if (!pageTarget) {
        if (context.isFallback) {
            redirect(context.linker.toPathInSpace('/'));
        }
        notFound();
    }

    const { page, ancestors } = pageTarget;
    const { revision, linker } = context;

    let title = getPageFullTitle(context, page);
    let updatesPage: number | undefined;
    if (props.updatesPage) {
        const document = await getPageDocument(context, page);
        if (document) {
            const eligibility = getUpdatesPaginationEligibility(document);
            if (eligibility.status === 'eligible') {
                const { page: pageNumber } = getUpdatesPageRange(
                    props.updatesPage,
                    eligibility.updates.length
                );
                title = `${title} (Page ${pageNumber})`;
                updatesPage = pageNumber;
            }
        }
    }
    const canonical = getPageCanonicalURL({ context, page, pageMetaLinks, updatesPage });

    const alternates = pageMetaLinks?.alternates.reduce<{
        languages: Record<string, string>;
        generic: {
            title?: string;
            url: string;
        }[];
    }>(
        (acc, alt) => {
            if (alt.space?.language) {
                const tag = toLanguageTag(alt.space.language);
                const url = URL.canParse(alt.href) ? alt.href : linker.toAbsoluteURL(alt.href);
                if (tag === alt.space.language) {
                    acc.languages[tag] = url;
                } else {
                    // A formal `de` variant keeps `hreflang="de"` when both registers exist.
                    acc.languages[tag] ??= url;
                }
            } else {
                acc.generic.push({
                    url: URL.canParse(alt.href) ? alt.href : linker.toAbsoluteURL(alt.href),
                });
            }
            return acc;
        },
        { languages: {}, generic: [] }
    );

    const revisionTags = getRevisionTags(revision);
    const pageTagSlugs =
        page.tags?.flatMap(({ tag }) => {
            const resolved = resolveTag(tag.tag, revisionTags);
            return resolved ? [resolved.slug] : [];
        }) ?? [];

    return {
        title,
        description: await getPageDescription(context, page),
        keywords: page.keywords?.length ? page.keywords : undefined,
        other: {
            'gitbook:page-tag': pageTagSlugs,
        },
        alternates: {
            canonical,
            languages: alternates?.languages,
            types: {
                'text/markdown': `${linker.toAbsoluteURL(linker.toPathInSpace(page.path))}.md`,
                // Currently it will output with an empty "type" like <link rel="alternate" href="..." type />
                // Team at Vercel is aware of this and will ensure it will be omitted when the value is empty in future versions of Next.js
                // https://gitbook.slack.com/archives/C04K6MV5W1K/p1763034072958419?thread_ts=1762937203.511629&cid=C04K6MV5W1K
                ...(alternates?.generic ? { '': alternates?.generic } : {}),
            },
        },
        // og:title and og:description are inherited from `title` and `description` by Next.js.
        openGraph: {
            type: 'website',
            url: canonical,
            images: [await getPageSocialImageURL(context, page)],
        },
        robots:
            isSiteIndexable(context) && isPageIndexable(ancestors, page)
                ? 'index, follow'
                : 'noindex, nofollow',
    };
}

/**
 * Metadata for the page-not-found response, so it isn't indexed under the site's own title.
 */
export async function generateSitePageNotFoundMetadata(
    context: GitBookSiteContext
): Promise<Metadata> {
    const language = await getSpaceLanguage(context);

    return {
        title: `${tString(language, 'notfound_title')} | ${context.site.title}`,
        robots: 'noindex, nofollow',
    };
}

/**
 * Fetches all the data required to render the site page.
 */
export async function getSitePageData(props: SitePageProps) {
    const resolved = await resolveSitePageTarget(props);
    return loadSitePageContent(resolved, props.updatesPage);
}

type ResolvedSitePageTarget = Awaited<ReturnType<typeof resolveSitePageTarget>>;

/**
 * Resolve the target page and handle missing-page 404s and canonical redirects before streaming.
 */
async function resolveSitePageTarget(props: SitePageProps) {
    const { context, pageTarget } = await fetchPageData(props.context, props.pageParams);

    const rawPathname = getPathnameParam(props.pageParams);
    if (!pageTarget) {
        const pathname = getLowercasePathnameRedirect(rawPathname);
        if (pathname !== null) {
            // If the pathname was not normalized, redirect to the normalized version
            // before trying to resolve the page again
            redirect(context.linker.toPathForPagePath({ path: pathname }));
        } else {
            // If the page is not found and we are in fallback mode, return a redirect to the basepath
            if (context.isFallback) {
                redirect(context.linker.toPathForPagePath({ path: '/' }));
            }
            notFound();
        }
    }

    const customHomePage = resolveSiteSpaceCustomHomePage(
        context.siteSpace,
        context.revision.pages
    );
    // Without a custom home page, a page has a single canonical path. With one, the custom
    // home page also gains the site space's root as a valid alias.
    const expectedPagePaths = customHomePage
        ? getSiteSpacePagePaths(context.siteSpace, context.revision.pages, pageTarget.page)
        : [getPagePath(context.revision.pages, pageTarget.page)];

    if (!expectedPagePaths.includes(rawPathname)) {
        redirect(
            context.linker.toPathForPage({
                pages: context.revision.pages,
                page: pageTarget.page,
            })
        );
    }

    return {
        context,
        pageTarget,
        rawPathname,
    };
}

async function loadSitePageContent(
    resolved: ResolvedSitePageTarget,
    updatesPage: number | undefined
) {
    const { context, pageTarget, rawPathname } = resolved;
    const { customization, visibleSections } = context;
    const { page, ancestors } = pageTarget;

    const withTopHeader = customization.header.preset !== CustomizationHeaderPreset.None;
    const withFullPageCover = !!(
        page.cover &&
        page.layout.cover &&
        (page.layout.coverSize === 'full' || page.layout.coverSize === 'background')
    );
    const withPageFeedback = customization.feedback.enabled;

    const withSections = Boolean(visibleSections && visibleSections.list.length > 0);

    const [pageMetaLinks, fullDocument] = await Promise.all([
        resolvePageMetaLinks(context, page.id),
        getPageDocument(context, page),
    ]);
    const pageHref = context.linker.toPathForPagePath({ path: rawPathname });
    let filterableTags: RevisionTag[] = [];
    let document = fullDocument;
    let pagination = null;
    let eligibility = null;
    if (fullDocument) {
        filterableTags = getDocumentFilterableTags(fullDocument, context.revision);
        ({ document, pagination, eligibility } = paginateUpdatesDocument(
            fullDocument,
            context.revision,
            {
                page: updatesPage ?? 1,
            }
        ));
    }

    if (eligibility?.status === 'skipped' || pagination || updatesPage) {
        const logger = getLogger().subLogger('updatesPagination', {
            labels: { siteId: context.site.id, pageId: page.id },
        });
        if (eligibility?.status === 'skipped') {
            logger.info('Skipped updates pagination', {
                reason: eligibility.reason,
                totalUpdates: eligibility.totalUpdates,
                updatesBlocks: eligibility.updatesBlocks,
            });
        }
        if (updatesPage && (!pagination || pagination.isClamped)) {
            const targetPage = pagination?.page ?? 1;
            logger.info('Redirected out-of-range updates page', {
                requestedPage: updatesPage,
                targetPage,
            });
            if (targetPage > 1) {
                redirect(`${pageHref}?${UPDATES_PAGE_SEARCH_PARAM}=${targetPage}`);
            }
            redirect(pageHref);
        }
        if (pagination) {
            logger.info('Rendered updates page', {
                page: pagination.page,
                totalItems: pagination.totalItems,
                totalPages: pagination.totalPages,
            });
        }
    }

    const iconStyle = getCustomizationIconStyle(customization);
    const iconSources = await getInlineIconSources(
        context,
        getContentInlineIconSourceRequests({
            iconStyle,
            document,
        })
    );

    let updatesBaseHref: string | undefined;
    if (pagination) {
        updatesBaseHref = pageHref;
    }

    return {
        context,
        page,
        ancestors,
        document,
        withSections,
        withPageFeedback,
        withFullPageCover,
        withTopHeader,
        pageMetaLinks,
        iconSources,
        filterableTags,
        pagination,
        updatesBaseHref,
    };
}

/**
 * Fetches the page data matching the requested pathname and fallback to root page when page is not found.
 */
async function getPageDataWithFallback(args: {
    context: GitBookSiteContext;
    pagePathParams: PagePathParams;
}) {
    const { context: baseContext, pagePathParams } = args;
    const { context, pageTarget } = await fetchPageData(baseContext, pagePathParams);
    const pageMetaLinks = await (pageTarget?.page
        ? resolvePageMetaLinks(context, pageTarget.page.id)
        : null);

    return {
        context: {
            ...context,
            page: pageTarget?.page,
        },
        pageTarget,
        pageMetaLinks,
    };
}

/**
 * Resolve the meta links (canonical and alternates) for a page.
 */
async function resolvePageMetaLinks(
    context: GitBookSiteContext,
    pageId: string
): Promise<PageMetaLinks> {
    const pageMetaLinks = await getDataOrNull(
        context.dataFetcher.listRevisionPageMetaLinks({
            spaceId: context.space.id,
            revisionId: context.revisionId,
            pageId,
        })
    );

    if (pageMetaLinks) {
        const canonicalResolution = pageMetaLinks.canonical
            ? resolveContentRef(pageMetaLinks.canonical, context).then((resolved) => resolved?.href)
            : null;

        const alternatesResolutions = (pageMetaLinks.alternates || []).map((link) =>
            resolveContentRef(link, context).then((resolved) => ({
                href: resolved?.href ?? null,
                space: resolved?.space
                    ? { id: resolved.space.id, language: resolved.space.language }
                    : null,
            }))
        );

        const [resolvedCanonical, resolvedAlternates] = await Promise.all([
            canonicalResolution,
            Promise.all(alternatesResolutions),
        ]);

        return {
            canonical: resolvedCanonical ?? null,
            alternates: resolvedAlternates.filter(
                (alt): alt is { href: string; space: AlternateLinkSpace | null } => !!alt.href
            ),
        };
    }

    return {
        canonical: null,
        alternates: [],
    };
}

/**
 * JSON-LD for an indexable page, or nothing when search engines shouldn't index it.
 */
async function SitePageStructuredData(props: {
    context: GitBookSiteContext;
    page: RevisionPageDocument;
    ancestors: AncestorRevisionPage[];
    pageMetaLinks: PageMetaLinks;
    updatesPage: number | undefined;
}) {
    const { context, page, ancestors, pageMetaLinks, updatesPage } = props;
    if (!isSiteIndexable(context) || !isPageIndexable(ancestors, page)) {
        return null;
    }

    const structuredData = serializeJSONLD(
        getPageStructuredData({
            page,
            url: getPageCanonicalURL({ context, page, pageMetaLinks, updatesPage }),
            description: await getPageDescription(context, page),
            image: await getPageSocialImageURL(context, page),
            siteTitle: context.site.title,
        })
    );
    return (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} />
    );
}

/**
 * Absolute canonical URL of a page, including the page number of paginated updates.
 */
function getPageCanonicalURL(args: {
    context: GitBookSiteContext;
    page: RevisionPageDocument;
    pageMetaLinks: PageMetaLinks | null;
    updatesPage: number | undefined;
}): string {
    const { context, page, pageMetaLinks, updatesPage } = args;
    const { linker, revision } = context;

    let rawCanonical: string;
    if (pageMetaLinks?.canonical) {
        let canonicalTarget = linker.toAbsoluteURL(pageMetaLinks.canonical);
        if (URL.canParse(pageMetaLinks.canonical)) {
            canonicalTarget = pageMetaLinks.canonical;
        }
        rawCanonical = new URL(canonicalTarget).toString();
    } else {
        rawCanonical = linker.toAbsoluteURL(linker.toPathForPage({ pages: revision.pages, page }));
    }
    // Trim trailing slashes in canonical URL to match the redirect behavior
    const canonical = rawCanonical.replace(/\/+$/, '');

    if (!updatesPage || pageMetaLinks?.canonical) {
        return canonical;
    }

    const url = new URL(canonical);
    url.searchParams.set(UPDATES_PAGE_SEARCH_PARAM, String(updatesPage));
    return url.toString();
}

async function getPageDescription(
    context: GitBookSiteContext,
    page: RevisionPageDocument
): Promise<string> {
    return (
        page.description ||
        (await getOpenAPIOperationPageDescription(context, page)) ||
        getSiteDescription(context) ||
        ''
    );
}

async function getPageSocialImageURL(
    context: GitBookSiteContext,
    page: RevisionPageDocument
): Promise<string> {
    const { customization, imageResizer, linker } = context;
    if (customization.socialPreview.url) {
        return getResizedImageURL(imageResizer, customization.socialPreview.url, {
            width: 1200,
            height: 630,
        });
    }
    return linker.toAbsoluteURL(linker.toPathInSpace(`~gitbook/ogimage/${page.id}`));
}
