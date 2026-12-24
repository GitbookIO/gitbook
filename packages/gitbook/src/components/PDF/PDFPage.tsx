import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import * as React from 'react';

import {
    type Revision,
    type RevisionPageDocument,
    type RevisionPageGroup,
    type SiteCustomizationSettings,
    SiteInsightsTrademarkPlacement,
    type Space,
} from '@gitbook/api';
import { Icon, IconsProvider } from '@gitbook/icons';
import { isOrganizationIconName } from '@gitbook/icons/organizationIcons';
import { IconStyle } from '@gitbook/icons/types';

import { ImagesLoadingStatus } from './ImagesLoadingStatus';
import { createPDFLinker, getPagePDFContainerId } from './linker';
import { PageControlButtons } from './PageControlButtons';
import { PDFPrintControls } from './PDFPrintControls';
import { type PDFSearchParams, getPDFSearchParams, parseRequestedPDFLimit } from './urls';
import { DocumentView } from '@/components/DocumentView';
import { Trademark } from '@/components/TableOfContents/Trademark';
import type { PolymorphicComponentProp } from '@/components/utils/types';
import { getSpaceLanguage } from '@/intl/server';
import { tString } from '@/intl/translate';
import { sanitizeGitBookAppURL } from '@/lib/app';
import type { GitBookSiteContext, GitBookSpaceContext } from '@/lib/context';
import { getPageDocument } from '@/lib/data';
import { getContentInlineIconSourceRequests, getInlineIconSources } from '@/lib/icons/inline';
import { type GitBookLinker, createLinker, linkerWithAbsoluteURLs } from '@/lib/links';
import { type LogLabels, getLogger } from '@/lib/logger';
import './pdf.css';
import { resolvePageId } from '@/lib/pages';
import { getLinkerForSiteSpace } from '@/lib/sites';
import { tcls } from '@/lib/tailwind';
import { defaultCustomization } from '@/lib/utils';

/**
 * Generate the metadata for the PDF page.
 */
export async function generatePDFMetadata(
    context: GitBookSpaceContext | GitBookSiteContext
): Promise<Metadata> {
    return {
        title: 'site' in context ? context.site.title : context.space.title,
        robots: 'noindex, nofollow',
    };
}

/**
 * Render a space as a standalone HTML page that can be printed as a PDF.
 */
export async function PDFPage(props: {
    context: GitBookSpaceContext | GitBookSiteContext;
    searchParams: { [key: string]: string };
}) {
    const baseContext = props.context;
    const searchParams = new URLSearchParams(props.searchParams);
    const pdfParams = getPDFSearchParams(searchParams);

    const customization =
        'customization' in baseContext ? baseContext.customization : defaultCustomization();
    const language = await getSpaceLanguage(baseContext);

    // Compute the pages to render
    const { pages, total } = selectPages(baseContext.revision.pages, pdfParams);

    const rawLimit = searchParams.get('limit');
    const requestedLimit = parseRequestedPDFLimit(rawLimit);
    const normalized = rawLimit !== null && rawLimit !== String(pdfParams.limit);
    const labels: LogLabels = { spaceId: baseContext.space.id };
    if ('site' in baseContext) {
        labels.siteId = baseContext.site.id;
    }
    getLogger()
        .subLogger('pdf', { labels })
        .info('Rendering PDF', {
            requestedLimit,
            effectiveLimit: pdfParams.limit,
            renderedPages: pages.length,
            totalPages: total,
            only: Boolean(pdfParams.only),
            normalized,
        });
    const pageIds = pages.map(
        ({ page }) => [page.id, getPagePDFContainerId(page)] as [string, string]
    );

    // Build a linker that create anchor links for the pages rendered in the PDF page.
    const linker = createPDFLinker(baseContext.linker, pages, getPublishedLinker(baseContext));

    const context: GitBookSpaceContext = {
        ...baseContext,
        linker,
    };

    return (
        <div className="print-mode">
            {pdfParams.back !== 'false' ? (
                <div className={tcls('fixed', 'left-12', 'top-12', 'print:hidden', 'z-50')}>
                    <a
                        title={tString(language, 'pdf_goback')}
                        href={
                            (pdfParams.back ? sanitizeGitBookAppURL(pdfParams.back) : null) ??
                            linker.toAbsoluteURL(linker.toPathInSpace(''))
                        }
                        className={tcls(
                            'flex',
                            'flex-row',
                            'items-center',
                            'justify-center',
                            'text-sm',
                            'text-tint',
                            'hover:text-primary',
                            'p-4',
                            'rounded-full',
                            'bg-white',
                            'shadow-xs',
                            'hover:shadow-md',
                            'border-slate-300',
                            'border'
                        )}
                    >
                        <Icon icon="arrow-left" className={tcls('size-6')} />
                    </a>
                </div>
            ) : null}

            <div className="fixed right-12 top-12 z-50 flex flex-col items-end gap-2 print:hidden">
                <PDFPrintControls language={language} />
                <ImagesLoadingStatus language={language} />
            </div>

            <PageControlButtons
                params={pdfParams}
                pageIds={pageIds}
                total={total}
                trademark={
                    customization.trademark.enabled ? (
                        <Trademark
                            context={context}
                            placement={SiteInsightsTrademarkPlacement.Pdf}
                        />
                    ) : null
                }
            />

            {pdfParams.only ? null : (
                <PDFSpaceIntro space={context.space} customization={customization} />
            )}
            {pages.map(({ page }) =>
                page.type === 'group' ? (
                    <PDFPageGroup key={page.id} space={context.space} page={page} />
                ) : (
                    <React.Suspense
                        key={page.id}
                        fallback={
                            <PrintPage id={getPagePDFContainerId(page)}>
                                <p>Loading...</p>
                            </PrintPage>
                        }
                    >
                        <PDFPageDocument page={page} context={context} />
                    </React.Suspense>
                )
            )}
        </div>
    );
}

function getPublishedLinker(
    context: GitBookSpaceContext | GitBookSiteContext
): GitBookLinker | undefined {
    const publishedURL =
        ('siteSpace' in context ? context.siteSpace.urls.published : undefined) ??
        context.space.urls.published;
    if (!publishedURL) {
        return undefined;
    }

    const url = new URL(publishedURL);
    const publishedLinker = linkerWithAbsoluteURLs(
        createLinker({
            protocol: url.protocol,
            host: url.host,
            siteBasePath: url.pathname,
            spaceBasePath: url.pathname,
        })
    );

    return 'siteSpace' in context
        ? getLinkerForSiteSpace(publishedLinker, context.siteSpace, context.revision.pages)
        : publishedLinker;
}

async function PDFSpaceIntro(props: { space: Space; customization: SiteCustomizationSettings }) {
    const { space, customization } = props;

    return (
        <PrintPage isFirst>
            <div className="flex items-center justify-center py-12">
                <h1 className="font-heading text-6xl font-bold">
                    {customization.title ?? space.title}
                </h1>
            </div>
        </PrintPage>
    );
}

async function PDFPageGroup(props: { space: Space; page: RevisionPageGroup }) {
    const { page } = props;

    return (
        <PrintPage id={getPagePDFContainerId(page)}>
            <div className="mt-10 flex break-before-page items-center justify-center py-12 print:mt-0">
                <h1 className="font-heading text-5xl font-bold">{page.title}</h1>
            </div>
        </PrintPage>
    );
}

async function PDFPageDocument(props: {
    page: RevisionPageDocument;
    context: GitBookSpaceContext;
}) {
    const { page, context } = props;
    const document = await getPageDocument(context, page);
    // The browser loads the other icons, so a slow one doesn't delay the document.
    const iconSources = await getInlineIconSources(
        context,
        getContentInlineIconSourceRequests({ iconStyle: IconStyle.Regular, document }).filter(
            ({ icon }) => isOrganizationIconName(icon)
        )
    );

    return (
        <PrintPage id={getPagePDFContainerId(page)}>
            <h1 className="font-heading text-4xl font-bold">{page.title}</h1>
            {page.description ? (
                <p className="mb-3 mt-2 decoration-primary/6">{page.description}</p>
            ) : null}

            {document ? (
                <IconsProvider iconSources={iconSources}>
                    <DocumentView
                        document={document}
                        style="mt-6 space-y-6"
                        blockStyle="max-w-full"
                        context={{
                            mode: 'print',
                            contentContext: {
                                ...context,
                                page,
                            },
                            getId: (id) => getPagePDFContainerId(page, id),
                            withLinkPreviews: false, // We don't want to render link previews in the PDF.
                        }}
                        // We consider all pages as offscreen in PDF mode
                        // to ensure we can efficiently render as many pages as possible
                        isOffscreen={true}
                    />
                </IconsProvider>
            ) : null}
        </PrintPage>
    );
}

function PrintPage(
    props: PolymorphicComponentProp<
        'div',
        {
            isFirst?: boolean;
        }
    >
) {
    const { children, isFirst, className, ...rest } = props;

    return (
        <div
            {...rest}
            className={tcls(
                className,
                'my-11',
                'print:my-0',
                'mx-auto',
                'max-w-4xl',
                'w-full',
                'p-12',
                'print:p-0',
                'shadow-xl',
                'print:shadow-none',
                'rounded-xs',
                'bg-white',
                'min-h-[29.7cm]',
                'print:min-h-0',
                isFirst ? null : 'break-before-page',
                'break-anywhere'
            )}
        >
            {children}
        </div>
    );
}

type FlatPageEntry = { page: RevisionPageDocument | RevisionPageGroup; depth: number };

/**
 * Compute the ordered flat set of pages to render.
 */
function selectPages(
    rootPages: Revision['pages'],
    params: PDFSearchParams
): { pages: FlatPageEntry[]; total: number } {
    const flattenPage = (
        page: RevisionPageDocument | RevisionPageGroup,
        depth: number
    ): FlatPageEntry[] => {
        return [
            { page, depth },
            ...page.pages.flatMap((child) => {
                if (child.type !== 'document') {
                    return [];
                }

                if (child.hidden) {
                    return [];
                }

                return flattenPage(child, depth + 1);
            }),
        ];
    };

    const limitTo = (entries: FlatPageEntry[]) => {
        return {
            pages: entries.slice(0, params.limit),
            total: entries.length,
        };
    };

    if (params.page) {
        const found = resolvePageId(rootPages, params.page);
        if (!found) {
            notFound();
        }

        if (!params.only) {
            return limitTo([{ page: found.page, depth: 0 }]);
        }

        return limitTo(flattenPage(found.page, 0));
    }

    const allPages = rootPages.flatMap((page) => {
        if (page.type !== 'document' && page.type !== 'group') {
            return [];
        }

        if (page.hidden) {
            return [];
        }

        return flattenPage(page, 0);
    });
    return limitTo(allPages);
}
