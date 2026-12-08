import React from 'react';

import {
    type JSONDocument,
    type RevisionPageDocument,
    type RevisionTag,
    SiteAdsStatus,
    SiteInsightsAdPlacement,
} from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import { Ad } from '../Ads';
import { UpdatesTagFilters } from '../DocumentView/UpdatesFilter';
import { PageFeedbackForm } from '../PageFeedback';
import { SideSheet } from '../primitives/SideSheet';
import { ThemeToggler } from '../ThemeToggler';
import { PageAsideCloseButton } from './PageAsideButton';
import { PaginatedScrollSectionsList, ScrollSectionsList } from './ScrollSectionsList';
import { ScrollToTopButton } from './ScrollToTopButton';
import { getSpaceLanguage, t, tString } from '@/intl/server';
import type { GitBookSiteContext } from '@/lib/context';
import { getDocumentSections } from '@/lib/document-sections';
import { tcls } from '@/lib/tailwind';

/**
 * Aside listing the headings in the document.
 */
export async function PageAside(props: {
    page: RevisionPageDocument;
    document: JSONDocument | null;
    filterableTags: RevisionTag[];
    withUpdatesPagination: boolean;
    context: GitBookSiteContext;
    withHeaderOffset: { sectionsHeader: boolean; topHeader: boolean };
    withFullPageCover: boolean;
    withPageFeedback: boolean;
}) {
    const { page, document, filterableTags, withPageFeedback, context } = props;
    const { customization, site } = context;
    const language = await getSpaceLanguage(context);

    return (
        <SideSheet
            side="right"
            toggleClass="outline-open"
            withOverlay
            withCloseButton
            className={tcls(
                'group/aside',
                'order-last',

                'xl:sticky',
                'w-64',

                // Without header
                'lg:top-0',
                'lg:max-h-screen',

                // With header
                'lg:site-header:top-16',
                'lg:site-header:max-h-[calc(100vh-4rem)]',

                // With header & sections
                'lg:site-header-sections:top-27',
                'lg:site-header-sections:max-h-[calc(100vh-6.75rem)]',

                // Client-side dynamic positioning (CSS vars applied by script)
                'lg:[html[style*="--outline-top-offset"]_&]:top-(--outline-top-offset)!',
                'lg:[html[style*="--outline-height"]_&]:max-h-[calc(var(--outline-height)-var(--footer-overlap,0px))]!',

                'layout-default:max-xl:border-l',
                'layout-wide:max-3xl:border-l',
                'border-tint-subtle',

                'p-4',
                'pt-8',
                'ml-4',

                'break-anywhere', // To prevent long words in headings from breaking the layout

                'lg:z-10',
                'lg:hover:z-12',
                'layout-default:xl:chat-closed:pr-0',
                'layout-default:xl:chat-closed:pl-8',
                'layout-default:xl:chat-closed:flex!',
                'layout-default:xl:chat-closed:animate-footer-overlap!',
                'layout-default:3xl:flex!',
                'layout-default:3xl:animate-footer-overlap!',

                // In layout-wide mode, hide outline when viewport is too narrow
                // or when chat is open and viewport is narrow, to prevent layout overflow
                'layout-wide:xl:-mr-68',
                'layout-wide:3xl:chat-closed:flex!',
                'layout-wide:3xl:chat-closed:animate-footer-overlap!',

                // Show outline if page has OpenAPI block
                // TODO: remove this in favour of a nicer, more immediately accessible solution in the future.
                'page-api-block:page-has-outline:min-[96rem]:max-3xl:-mr-[max(calc((100vw-90rem)/2),0rem)]',
                'page-api-block:page-has-outline:min-[96rem]:flex!',
                'page-api-block:page-has-outline:min-[96rem]:animate-footer-overlap!',
                'page-api-block:page-has-outline:min-[96rem]:border-l-0',
                'page-api-block:page-has-outline:min-[96rem]:pl-8',

                // Only add a background once the element is positioned correctly, to prevent
                // overlapping the page cover. Kept opaque wherever the outline is a toggleable
                // overlay (below xl in any layout, and xl–3xl in wide layout, where it opens as
                // a desktop SideSheet), but dropped for the permanent outline column so a bleeding
                // cards carousel can scroll behind it.
                'max-xl:hydrated:site-background',
                'layout-wide:max-3xl:hydrated:site-background',
                'text-tint',
                'contrast-more:text-tint-strong'
                // The cover-aware text color lives on the individual rows below, not here: the
                // outline column is tall enough to always cross the cover's bottom edge, and a
                // container can't carry a single correct color for text on both sides of it.
            )}
        >
            <div className="flex h-full w-full shrink-0 flex-col overflow-hidden">
                {page.layout.outline ? (
                    <>
                        {filterableTags.length > 0 ? (
                            <UpdatesTagFilters
                                tags={filterableTags}
                                tagsLabel={tString(language, 'tags')}
                                clearLabel={tString(language, 'clear')}
                            />
                        ) : null}
                        <div
                            className={tcls(
                                'mb-3 ml-3 flex page-no-outline:hidden items-center justify-between max-lg:hidden',
                                filterableTags.length > 0 && 'mt-4'
                            )}
                        >
                            <ScrollToTopButton
                                data-cover-aware-text
                                className="leading-wider xl:page-cover-background:text-contrast-cover flex cursor-pointer items-center gap-1 text-xs font-semibold uppercase text-tint"
                            >
                                <Icon icon="block-quote" className="size-3" />{' '}
                                {t(language, 'on_this_page')}
                            </ScrollToTopButton>
                            <PageAsideCloseButton className="page-api-block:min-[96rem]:hidden layout-default:xl:hidden layout-wide:3xl:hidden" />
                        </div>
                        <div className="flex shrink flex-col overflow-hidden">
                            {document ? (
                                <React.Suspense fallback={null}>
                                    <PageAsideSections
                                        document={document}
                                        context={context}
                                        withUpdatesPagination={props.withUpdatesPagination}
                                    />
                                </React.Suspense>
                            ) : null}
                            <PageAsideActions page={page} withPageFeedback={withPageFeedback} />
                        </div>
                    </>
                ) : null}
                {customization.themes.toggeable || site.ads ? (
                    <PageAsideFooter context={context} />
                ) : null}
            </div>
        </SideSheet>
    );
}

async function PageAsideSections(props: {
    document: JSONDocument;
    context: GitBookSiteContext;
    withUpdatesPagination: boolean;
}) {
    const { document, context } = props;

    const sections = await getDocumentSections(context, document);

    if (props.withUpdatesPagination) {
        return <PaginatedScrollSectionsList sections={sections} />;
    }

    return sections.length > 1 ? (
        <div data-gb-page-outline className="overflow-y-auto">
            <ScrollSectionsList sections={sections} />
        </div>
    ) : null;
}

function PageAsideActions(props: { withPageFeedback: boolean; page: RevisionPageDocument }) {
    const { page, withPageFeedback } = props;

    return (
        <div
            className={tcls(
                'flex flex-col gap-3',
                'border-tint-subtle border-t first:border-none',
                'sidebar-list-default:px-3 pt-5 first:pt-0',
                'empty:hidden'
            )}
        >
            {withPageFeedback ? (
                <React.Suspense fallback={null}>
                    <PageFeedbackForm pageId={page.id} />
                </React.Suspense>
            ) : null}
        </div>
    );
}

async function PageAsideFooter(props: { context: GitBookSiteContext }) {
    const { context } = props;
    const { customization, site, space } = context;

    return (
        <div
            className={tcls(
                'sticky bottom-0 z-10 mt-auto flex flex-col',
                'border-tint-subtle',
                'pt-4'
            )}
        >
            {/* Mode Switcher */}
            {customization.themes.toggeable ? (
                <div className="flex items-center justify-end">
                    <React.Suspense fallback={null}>
                        <ThemeToggler />
                    </React.Suspense>
                </div>
            ) : null}
            <Ad
                zoneId={
                    site?.ads && site.ads.status === SiteAdsStatus.Live ? site.ads.zoneId : null
                }
                placement={SiteInsightsAdPlacement.Aside}
                spaceId={space.id}
                siteAdsStatus={site?.ads?.status ? site.ads.status : undefined}
                ignore={process.env.NODE_ENV !== 'production'}
                style={site?.ads ? 'mt-4' : undefined}
            />
        </div>
    );
}
