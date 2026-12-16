import type React from 'react';

import { SiteInsightsTrademarkPlacement } from '@gitbook/api';

import { MCPConnectButton } from '../MCPConnect/MCPConnectButton';
import { ScrollContainer } from '../primitives/ScrollContainer';
import { SideSheet } from '../primitives/SideSheet';
import { BackToSpaceButton } from './BackToSpaceButton';
import { encodeClientTableOfContents } from './encodeClientTableOfContents';
import { PagesList } from './PagesList';
import { TableOfContentsScript } from './TableOfContentsScript';
import { Trademark } from './Trademark';
import type { GitBookSiteContext } from '@/lib/context';
import { getLLMsFullTxtURL, getLLMsTxtURL } from '@/lib/llms-directive';
import { getVisitorMcpURL, isMcpConnectButtonEnabled } from '@/lib/mcp/endpoints';
import { getSiteStructureTitle } from '@/lib/sites';
import { tcls } from '@/lib/tailwind';

/**
 * Sidebar container, responsible for setting the right dimensions and position for the sidebar.
 */
export async function TableOfContents(props: {
    context: GitBookSiteContext;
    header?: React.ReactNode; // Displayed outside the scrollable TOC as a sticky header
    innerHeader?: React.ReactNode; // Displayed outside the scrollable TOC, directly above the page list
    withTrademark?: boolean;
    className?: string;
}) {
    const { innerHeader, context, header, className, withTrademark = true } = props;
    const { customization, revision } = context;

    const pages = await encodeClientTableOfContents(context, revision.pages, revision.pages);
    const withMcpButton = isMcpConnectButtonEnabled(context);

    return (
        <>
            <SideSheet
                side="left"
                data-testid="table-of-contents"
                data-gb-table-of-contents
                toggleClass="navigation-open"
                withOverlay={true}
                withCloseButton={true}
                className={tcls(
                    'group/table-of-contents',
                    'text-sm',

                    'grow-0',
                    'shrink-0',

                    'w-4/5',
                    'md:w-1/2',
                    'lg:w-72',

                    'max-lg:not-sidebar-filled:bg-tint-base',
                    'max-lg:not-sidebar-filled:border-r',
                    'border-tint-subtle',

                    'lg:flex!',
                    'lg:animate-none!',
                    'lg:sticky',
                    'lg:mr-12',
                    'lg:z-0',

                    'layout-wide:no-sidebar:lg:fixed',
                    // Wide content spans the header, so the full trademark only fits beside it from 132rem.
                    'layout-wide:no-sidebar:lg:max-[132rem]:w-12',
                    'layout-wide:no-sidebar:lg:left-5',
                    'layout-wide:no-sidebar:lg:z-29',

                    'layout-default:no-sidebar:lg:max-xl:fixed',
                    'layout-default:no-sidebar:lg:max-xl:w-12',
                    'layout-default:no-sidebar:lg:max-xl:left-5',
                    'layout-default:no-sidebar:lg:max-xl:z-29',

                    // Server-side static positioning
                    'lg:top-0',
                    'lg:h-screen',
                    'lg:announcement:h-[calc(100vh-4.25rem)]',

                    // With header
                    'lg:site-header:top-16',
                    'lg:site-header:h-[calc(100vh-4rem)]',
                    'lg:announcement:site-header:h-[calc(100vh-4rem-4.25rem)]',

                    'lg:site-header-sections:top-27',
                    'lg:site-header-sections:h-[calc(100vh-6.75rem)]',
                    'lg:site-header-sections:announcement:h-[calc(100vh-6.75rem-4.25rem)]',

                    // Client-side dynamic positioning (CSS vars applied by script)
                    'lg:[html[style*="--toc-top-offset"]_&]:top-(--toc-top-offset)!',
                    'lg:[html[style*="--toc-height"]_&]:h-(--toc-height)!',
                    'lg:page-no-toc:[html[style*="--outline-top-offset"]_&]:top-(--outline-top-offset)!',
                    'lg:page-no-toc:[html[style*="--outline-height"]_&]:h-(--outline-height)!',

                    'pt-6 pb-4',
                    'supports-[-webkit-touch-callout]:pb-[env(safe-area-inset-bottom)]', // Override bottom padding on iOS since we have a transparent bottom bar
                    'lg:max-3xl:has-sidebar:sidebar-filled:layout-default:pr-6',
                    'max-lg:pl-8',

                    'flex',
                    'flex-col',
                    'min-h-0',
                    'gap-4',
                    className
                )}
            >
                {header}
                <div // The actual sidebar, either shown with a filled bg or transparent.
                    className={tcls(
                        '-ms-5', // By default we shift the sidebar to the left to compensate for the PagesList padding.
                        'layout-wide:no-sidebar:ms-0 layout-default:no-sidebar:lg:max-xl:ms-0',
                        'relative flex min-h-0 grow flex-col border-tint-subtle',

                        'sidebar-filled:bg-tint-subtle',
                        'theme-muted:bg-tint-subtle',
                        '[html.sidebar-filled.theme-bold.tint_&]:bg-tint-subtle',
                        '[html.sidebar-filled.theme-muted_&]:bg-tint-base',
                        '[html.sidebar-filled.theme-bold.tint_&]:bg-tint-base',
                        '[html.sidebar-filled.theme-gradient_&]:border',
                        'max-lg:sidebar-filled:border',
                        'lg:page-no-toc:bg-transparent!',
                        'lg:page-no-toc:border-none!',

                        'sidebar-filled:rounded-2xl',
                        'straight-corners:rounded-none',
                        '[html.sidebar-filled.circular-corners_&]:layout-wide:rounded-4xl'
                    )}
                >
                    {/* When the footer pushes the sidebar up, the list sticks where it was and is cut off above the trademark.
                    Sticky, not a transform: a transformed ancestor breaks the fixed backgrounds of group titles.
                    `-mt-4` keeps the clip off the scroll-back button; `-mb-[100vh]` lets the list stick past its parent's end. */}
                    <div
                        data-gb-toc-list-clip
                        className="-mt-4 flex min-h-0 grow flex-col overflow-y-clip pt-4"
                    >
                        <div className="lg:has-sidebar:top-(--toc-list-top) flex min-h-0 grow flex-col lg:has-sidebar:sticky lg:has-sidebar:-mb-[100vh] lg:has-sidebar:h-full lg:has-sidebar:flex-none">
                            <BackToSpaceButton
                                spaceId={context.space.id}
                                // Use the section/variant title as shown in the site navigation,
                                // falling back to the site title for the default space.
                                spaceTitle={getSiteStructureTitle(context) || context.site.title}
                            />
                            {innerHeader}
                            <ScrollContainer
                                data-testid="toc-scroll-container"
                                orientation="vertical"
                                className="lg:has-sidebar:animate-footer-counter-space"
                                contentClassName="flex flex-col p-2 gutter-stable"
                                active="[data-active=true]"
                                followActive
                                leading={{
                                    fade: true,
                                    button: {
                                        className: '-mt-4',
                                    },
                                }}
                            >
                                <PagesList
                                    pages={pages}
                                    isRoot={true}
                                    style="grow border-tint-subtle sidebar-list-line:border-l page-no-toc:hidden"
                                />
                            </ScrollContainer>
                        </div>
                    </div>
                    {withMcpButton ? (
                        <MCPConnectButton
                            mcpURL={getVisitorMcpURL(context)}
                            siteTitle={context.site.title}
                            llmsTxtURL={getLLMsTxtURL(context)}
                            llmsFullTxtURL={getLLMsFullTxtURL(context)}
                            className="layout-wide:no-sidebar:lg:max-[132rem]:hidden m-2 mt-auto px-4 py-3.5 max-lg:hidden layout-default:no-sidebar:lg:max-xl:hidden"
                        />
                    ) : null}
                    {withTrademark && customization.trademark.enabled ? (
                        <>
                            {/* Normal trademark shown when there's a TOC */}
                            <Trademark
                                context={context}
                                placement={SiteInsightsTrademarkPlacement.Sidebar}
                                className={tcls(
                                    'm-2 px-4 py-3.5 layout-wide:no-sidebar:lg:max-[132rem]:hidden layout-default:no-sidebar:lg:max-xl:hidden',
                                    withMcpButton ? 'mt-0' : 'mt-auto'
                                )}
                                truncate={false}
                            />

                            {/* IconOnly trademark shown when there's no TOC */}
                            <Trademark
                                context={context}
                                placement={SiteInsightsTrademarkPlacement.Sidebar}
                                className={tcls(
                                    'mb-2 min-[132rem]:hidden layout-default:hidden self-start bg-tint-base depth-flat:bg-tint-base has-sidebar:hidden layout-default:no-sidebar:lg:max-xl:flex'
                                )}
                                iconOnly={true}
                            />
                        </>
                    ) : null}
                </div>
            </SideSheet>
            <TableOfContentsScript />
        </>
    );
}
