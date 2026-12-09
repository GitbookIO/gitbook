import type { Metadata } from 'next';

import { SiteInsightsDisplayContext } from '@gitbook/api';

import { PaginatedUpdatesProvider } from '../DocumentView/PaginatedUpdates';
import { CountryPicker } from '../Header/CountryPicker';
import { HeaderMobileMenu } from '../Header/HeaderMobileMenu';
import { SpacesDropdown, TranslationsDropdown } from '../Header/SpacesDropdown';
import { PageBody } from '../PageBody';
import { ScrollContainer } from '../primitives/ScrollContainer';
import { SiteSectionTabs, encodeClientSiteSections } from '../SiteSections';
import { categorizeVariants } from '../SpaceLayout/categorizeVariants';
import { TableOfContents } from '../TableOfContents';
import { EmbeddableDocsPageControlButtons } from './EmbeddableDocsPageControlButtons';
import {
    EmbeddableFrameBody,
    EmbeddableFrameButtons,
    EmbeddableFrameHeader,
    EmbeddableFrameHeaderMain,
    EmbeddableFrameMain,
    EmbeddableFrameSidebar,
    EmbeddableFrameTitle,
} from './EmbeddableFrame';
import {
    EmbeddableIframeButtons,
    EmbeddableIframeCloseButton,
    EmbeddableIframeFrame,
    EmbeddableIframeTabs,
    EmbeddableNavigateEvent,
} from './EmbeddableIframeAPI';
import { getEmbeddableDocsNavigateEvent, getEmbeddablePagePublishedPath } from './navigate-event';
import { type PagePathParams, getSitePageData } from '@/components/SitePage';
import type { GitBookSiteContext } from '@/lib/context';
import { getEmbeddableBaseURL } from '@/lib/embeddable';

export const dynamic = 'force-static';

type EmbeddableDocsPageProps = {
    context: GitBookSiteContext;
    pageParams: PagePathParams;
    updatesPage?: number;
};

/**
 * Page component for the embed docs page.
 */
export async function EmbeddableDocsPage(
    props: EmbeddableDocsPageProps & { staticRoute: boolean }
) {
    const { context } = props;
    const {
        page,
        document,
        ancestors,
        withPageFeedback,
        pagination,
        updatesBaseHref,
        filterableTags,
    } = await getSitePageData(props);
    let pageBody = (
        <PageBody
            context={context}
            page={page}
            ancestors={ancestors}
            document={document}
            withPageFeedback={withPageFeedback}
            insightsDisplayContext={SiteInsightsDisplayContext.Embed}
            staticRoute={props.staticRoute}
            updatesBaseHref={updatesBaseHref}
        />
    );
    if (pagination) {
        pageBody = (
            <PaginatedUpdatesProvider
                key={`${context.space.id}/${context.revisionId}/${page.id}/${pagination.page}`}
                pageId={page.id}
                revisionId={context.revisionId}
                isEmbeddable
                tagSlugs={filterableTags.map((tag) => tag.slug)}
                initialPagination={pagination}
            >
                {pageBody}
            </PaginatedUpdatesProvider>
        );
    }

    const variants = categorizeVariants(context);
    const pageInput = { linker: context.linker, pages: context.revision.pages, page };
    const translationsDropdown =
        variants.translations.length > 1 ? (
            <TranslationsDropdown
                context={context}
                siteSpace={
                    variants.translations.find((space) => space.id === context.siteSpace.id) ??
                    context.siteSpace
                }
                siteSpaces={variants.translations}
                asEmbeddable
                className="max-md:[&_.button-content]:block"
            />
        ) : null;

    return (
        <EmbeddableIframeFrame className="site-background">
            <EmbeddableNavigateEvent {...getEmbeddableDocsNavigateEvent(pageInput)} />
            <EmbeddableFrameSidebar>
                <EmbeddableIframeTabs
                    active="docs"
                    baseURL={getEmbeddableBaseURL(context.linker)}
                    siteTitle={context.site.title}
                />
                <EmbeddableIframeButtons />
                <EmbeddableIframeCloseButton />
            </EmbeddableFrameSidebar>
            <EmbeddableFrameMain
                data-testid="embed-docs-page"
                className={variants.generic.length > 1 ? 'has-sidebar' : 'no-sidebar'}
            >
                <div className="relative flex flex-col border-b border-tint-subtle theme-bold:bg-header-background">
                    <EmbeddableFrameHeader className="theme-bold:text-header-link">
                        <HeaderMobileMenu className="-ml-2 theme-bold:text-header-link hover:theme-bold:bg-header-link/3 hover:theme-bold:text-header-link no-sidebar:hidden lg:hidden" />
                        <EmbeddableFrameHeaderMain>
                            <EmbeddableFrameTitle>{context.site.title}</EmbeddableFrameTitle>
                        </EmbeddableFrameHeaderMain>
                        <EmbeddableFrameButtons>
                            <EmbeddableDocsPageControlButtons
                                href={getEmbeddablePagePublishedPath(pageInput)}
                            />
                        </EmbeddableFrameButtons>
                    </EmbeddableFrameHeader>
                    {context.sections ? (
                        <SiteSectionTabs
                            className="not-theme-bold:-mt-2 theme-bold:bg-tint-base"
                            sections={encodeClientSiteSections(context, context.sections, {
                                asEmbeddable: true,
                            })}
                        >
                            {context.countryPicker ? (
                                <CountryPicker
                                    context={context}
                                    className="my-1.5 ml-2 self-start"
                                />
                            ) : null}
                            {variants.translations.length > 1 ? (
                                <TranslationsDropdown
                                    context={context}
                                    siteSpace={
                                        variants.translations.find(
                                            (space) => space.id === context.siteSpace.id
                                        ) ?? context.siteSpace
                                    }
                                    siteSpaces={variants.translations}
                                    asEmbeddable
                                    className="my-1.5 ml-2 self-start"
                                />
                            ) : null}
                        </SiteSectionTabs>
                    ) : null}
                </div>
                <EmbeddableFrameBody>
                    <ScrollContainer
                        orientation="vertical"
                        className="not-hydrated:animate-blur-in-slow -mx-4"
                        contentClassName="flex-row px-4"
                        leading={{ fade: false, button: true }}
                        trailing={{ fade: false, button: true }}
                    >
                        <TableOfContents
                            className="layout-wide:no-sidebar:lg:hidden!"
                            context={context}
                            withTrademark={false}
                            header={
                                !context.sections && context.countryPicker ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <CountryPicker
                                            context={context}
                                            className="max-md:[&_.button-content]:block"
                                        />
                                        {translationsDropdown}
                                    </div>
                                ) : !context.sections ? (
                                    translationsDropdown
                                ) : null
                            }
                            innerHeader={
                                variants.generic.length > 1 ? (
                                    <div className="my-5 flex flex-col gap-2 px-5 empty:hidden sidebar-default:mt-2">
                                        {variants.generic.length > 1 ? (
                                            <SpacesDropdown
                                                context={context}
                                                siteSpace={context.siteSpace}
                                                siteSpaces={variants.generic}
                                                asEmbeddable
                                                className="w-full px-3"
                                            />
                                        ) : null}
                                    </div>
                                ) : null
                            }
                        />
                        {pageBody}
                    </ScrollContainer>
                </EmbeddableFrameBody>
            </EmbeddableFrameMain>
        </EmbeddableIframeFrame>
    );
}

export async function generateEmbeddableDocsPageMetadata(
    _props: EmbeddableDocsPageProps
): Promise<Metadata> {
    return {
        robots: { index: false, follow: false },
    };
}
