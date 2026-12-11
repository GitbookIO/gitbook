import assertNever from 'assert-never';

import type {
    RevisionPage,
    RevisionPageDocument,
    SiteSection,
    SiteSectionGroup,
} from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import { SpacesDropdownMenuItems, type VariantSpace } from '../Header/SpacesDropdownMenuItem';
import { CONTENT_STYLE, CONTENT_STYLE_REDUCED } from '../layout';
import { hasConfiguredPageActions } from '../PageActions/pageActionsData';
import { PageActionsMenu } from '../PageActions/PageActionsMenu';
import { PageAsideToggleButton } from '../PageAside/PageAsideButton';
import { PageIcon } from '../PageIcon';
import {
    findBestTargetURL,
    getTargetURLForSiteSpace,
} from '../SiteSections/encodeClientSiteSections';
import { categorizeVariants } from '../SpaceLayout/categorizeVariants';
import { Tag } from '../Tag';
import { BreadcrumbItemDropdown, type BreadcrumbSibling } from './BreadcrumbItemDropdown';
import type { GitBookSiteContext, SiteStructureNode } from '@/lib/context';
import { type AncestorRevisionPage, resolveFirstDocument } from '@/lib/pages';
import { getLocalizedTitle } from '@/lib/sites';
import { getRevisionTags, resolveBlockTags } from '@/lib/tags';
import { tcls } from '@/lib/tailwind';

export async function PageHeader(props: {
    context: GitBookSiteContext;
    page: RevisionPageDocument;
    ancestors: AncestorRevisionPage[];
    withRSSFeed: boolean;
    /**
     * Whether the page has OpenAPI/Swagger blocks. On desktop, such pages get the page-actions
     * pinned below the site header (see the render below); everywhere else the header is left
     * exactly as-is.
     */
    hasAPIBlocks: boolean;
    asEmbeddable: boolean;
}) {
    const { context, page, ancestors, withRSSFeed, hasAPIBlocks, asEmbeddable } = props;
    const { revision, linker } = context;

    const hasAncestors = ancestors.length > 0;

    // Surface where the page lives in the site at the start of the breadcrumbs: the section (with
    // its enclosing section groups) and the variant. Each crumb also carries its siblings, so
    // hovering it reveals a dropdown to switch to them.
    // Only surface section crumbs when the site actually has more than one section to switch between
    // (mirroring the section tabs). A single-space site has one section named after the site, which
    // is not a meaningful breadcrumb.
    const hasMultipleSections = Boolean(
        context.visibleSections &&
        context.visibleSections.list.filter((item) => item.object !== 'site-external-link').length >
            1
    );
    const currentSection = hasMultipleSections ? (context.sections?.current ?? null) : null;
    // Variants to offer as a crumb: only the "generic" variants (versions, etc.). Language variants
    // are excluded — they belong to the dedicated language picker — using the same split it uses.
    // Only surface the variant crumb when there's more than one to switch between.
    const variantSpaces = categorizeVariants(context).generic;
    const currentSiteSpace = variantSpaces.length > 1 ? context.siteSpace : null;
    const contextCrumbs: BreadcrumbContextCrumb[] = [];
    if (currentSection) {
        // Walk the full section tree so the current section (and its enclosing groups) always shows
        // as a crumb, even when it's hidden in the site structure. Siblings are the other nodes at
        // the same level that the breadcrumb dropdown offers as section/group switch targets;
        // external links are intentionally excluded from those section-only targets.
        const chain = context.sections
            ? findSectionChain(context.sections.list, currentSection.id)
            : [];
        const visibleSectionIds = context.visibleSections
            ? collectSectionNodeIds(context.visibleSections.list)
            : null;
        for (const { node, siblings } of chain) {
            contextCrumbs.push({
                key: `section-${node.id}`,
                // Section groups have no URL of their own; only sections are navigable. Resolve the
                // section to the site space matching the current variant so switching sections keeps
                // the reader on their current variant (same logic as the section tabs).
                href:
                    node.object === 'site-section'
                        ? findBestTargetURL(context, node, asEmbeddable)
                        : undefined,
                label: getLocalizedTitle(node, context.locale),
                icon: node.icon,
                siblings: siblings
                    .filter(
                        (sibling): sibling is SectionNode => sibling.object !== 'site-external-link'
                    )
                    // Don't offer hidden sections/groups as switch targets.
                    .filter((sibling) => !visibleSectionIds || visibleSectionIds.has(sibling.id))
                    .map((sibling) => {
                        const href = getSectionNodeURL(context, sibling, asEmbeddable);
                        // Keep siblings whose URL is "" (the site's first page); only drop the ones
                        // with no resolvable URL at all.
                        return href !== undefined
                            ? {
                                  id: sibling.id,
                                  title: getLocalizedTitle(sibling, context.locale),
                                  href,
                                  icon: sibling.icon,
                                  isActive: sibling.id === node.id,
                              }
                            : null;
                    })
                    .filter((sibling) => sibling !== null),
            });
        }
    }
    if (currentSiteSpace) {
        contextCrumbs.push({
            key: `variant-${currentSiteSpace.id}`,
            href: getTargetURLForSiteSpace(context, currentSiteSpace, asEmbeddable),
            label: getLocalizedTitle(currentSiteSpace, context.locale),
            siblings: [],
            // Reuse the header's variant switcher rather than plain per-variant links, so each entry
            // resolves to the current page in the target variant (via per-page alternates) instead
            // of that variant's landing page.
            variantSwitcher: {
                slimSpaces: variantSpaces.map((siteSpace) => ({
                    id: siteSpace.id,
                    title: getLocalizedTitle(siteSpace, context.locale),
                    url: getTargetURLForSiteSpace(context, siteSpace, asEmbeddable),
                    isActive: siteSpace.id === currentSiteSpace.id,
                    spaceId: siteSpace.space.id,
                })),
                curPath: currentSiteSpace.path,
            },
        });
    }
    const hasBreadcrumbTrail = hasAncestors || contextCrumbs.length > 0;
    const tags = page.layout.tags
        ? resolveBlockTags(
              page.tags?.map(({ tag }) => tag),
              getRevisionTags(revision)
          )
        : [];
    const description = page.layout.description ? page.description : undefined;
    const withOutlineToggle = !asEmbeddable && page.layout.outline;

    const pageActionsEnabled = page.layout.actions !== false;

    // Show page actions if *any* of the configured actions are enabled, or if the RSS feed is
    // available. RSS is contextual (only on update/blog index pages) and is not part of the
    // configured `items` list, so it is checked separately.
    const withPageActionsMenu =
        pageActionsEnabled && (hasConfiguredPageActions(context) || withRSSFeed);

    // Crumbs alone never open the header: wide pages without a TOC hide them with CSS.
    const hasHeaderContent =
        page.layout.title ||
        Boolean(description) ||
        tags.length > 0 ||
        (withPageActionsMenu && hasBreadcrumbTrail);
    const showBreadcrumbs = hasHeaderContent && hasBreadcrumbTrail;

    if (!hasHeaderContent && !withPageActionsMenu && !withOutlineToggle) {
        return null;
    }

    const headerControls = (
        <div
            className={tcls(
                'flex gap-2',
                // Hide the wrapper (and its margins) when no control renders, e.g. an enabled action
                // that has nothing to show on this page.
                'empty:hidden',
                // Without text to wrap, keep the controls in flow and space only visible buttons.
                hasHeaderContent
                    ? ['float-right ml-4', showBreadcrumbs ? '-mb-1 -mt-1.5' : '-mt-3 xs:mt-2']
                    : ['ml-auto w-fit *:mb-6', withPageActionsMenu && '-mt-3 xs:mt-2'],
                // Pin controls below the site header on API pages, clear of an open outline drawer.
                hasAPIBlocks && [
                    'page-api-block:lg:sticky',
                    'page-api-block:lg:top-[calc(var(--toc-top-offset,4rem)+1rem)]',
                    'page-api-block:lg:z-20',
                    'lg:max-[96rem]:[body.outline-open:has(.openapi-block)_&]:hidden',
                ]
            )}
        >
            {withPageActionsMenu ? <PageActionsMenu context={context} page={page} /> : null}
            {withOutlineToggle ? <PageAsideToggleButton /> : null}
        </div>
    );

    const headerContent = (
        <>
            {showBreadcrumbs && (
                // Hide the breadcrumbs on wide pages that have no table of contents: there the
                // content spans the full width with no navigation column, so the crumbs sit stranded.
                <nav
                    aria-label="Breadcrumb"
                    // A background cover starts at the top of the page body, so the header always
                    // overlaps it: mark it here so it is never briefly unstyled before hydration.
                    data-cover-aware-text
                    data-over-cover
                    className="page-cover-background:text-contrast-cover flow-root text-xs leading-relaxed text-tint layout-wide:page-no-toc:hidden page-cover-background:opacity-9"
                >
                    <ol className="inline">
                        {contextCrumbs.map((crumb, index) => (
                            <li key={crumb.key} className="inline">
                                <ContextCrumb crumb={crumb} />
                                {(index !== contextCrumbs.length - 1 || hasAncestors) && (
                                    <BreadcrumbSeparator />
                                )}
                            </li>
                        ))}
                        {ancestors.map((breadcrumb, index) => {
                            const parentPages = ancestors[index - 1]?.pages ?? revision.pages;
                            // A group's own URL redirects to its first document, so link straight to it.
                            const target =
                                breadcrumb.type === 'group'
                                    ? (resolveFirstDocument([breadcrumb], [])?.page ?? breadcrumb)
                                    : breadcrumb;
                            const href = linker.toPathForPage({
                                pages: revision.pages,
                                page: target,
                            });
                            return (
                                <li key={breadcrumb.id} className="inline">
                                    <BreadcrumbItemDropdown
                                        href={href}
                                        label={breadcrumb.title}
                                        emoji={breadcrumb.emoji}
                                        icon={breadcrumb.icon}
                                        linkClassName={BREADCRUMB_LINK_CLASSES}
                                        siblings={getPageSiblings(
                                            context,
                                            parentPages,
                                            breadcrumb.id
                                        )}
                                    />
                                    {index !== ancestors.length - 1 && <BreadcrumbSeparator />}
                                </li>
                            );
                        })}
                    </ol>
                </nav>
            )}
            {tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => (
                        <Tag key={tag.slug} tag={tag} />
                    ))}
                </div>
            ) : null}
            {page.layout.title ? (
                <h1
                    // Comments on the whole page get their pin next to the title.
                    {...(context.changeRequest ? { 'data-comment-page-title': '' } : {})}
                    data-cover-aware-text
                    data-over-cover
                    className={tcls(
                        'text-2xl',
                        '@xs:text-3xl',
                        '@lg:text-4xl',
                        'leading-tight',
                        'font-heading',
                        'font-bold',
                        'flex',
                        'items-center',
                        'gap-[.5em]',
                        'grow',
                        'text-pretty',
                        'clear-right',
                        'xs:clear-none',
                        'page-cover-background:text-contrast-cover'
                    )}
                >
                    <PageIcon page={page} style={['text-tint-subtle', 'shrink-0']} />
                    {page.title}
                </h1>
            ) : null}
            {description ? (
                <p
                    data-cover-aware-text
                    data-over-cover
                    className={tcls(
                        CONTENT_STYLE_REDUCED,
                        'text-lg',
                        'page-cover-background:text-contrast-cover',
                        'text-tint contrast-more:text-tint-strong',
                        'clear-both',
                        // See the header's clearfix below.
                        hasAPIBlocks && 'page-api-block:lg:clear-none'
                    )}
                >
                    {description}
                </p>
            ) : null}
        </>
    );

    const headerClassName = tcls(
        CONTENT_STYLE,
        'after:clear-both after:block',
        hasHeaderContent ? 'mb-6 space-y-3' : 'flow-root',
        // Never clear the actions while they're a sticky float: Firefox clears their stuck position,
        // so the header grows as the page scrolls, which shifts the page and grows it again.
        hasAPIBlocks && 'page-api-block:lg:after:clear-none'
    );

    // Sticky API controls need the full-height content wrapper as their containing block.
    return hasAPIBlocks ? (
        <>
            {headerControls}
            <header className={headerClassName}>{headerContent}</header>
        </>
    ) : (
        <header className={headerClassName}>
            {headerControls}
            {headerContent}
        </header>
    );
}

/**
 * Shared styling for the individual breadcrumb links. Uses normal casing/weight to match the way
 * breadcrumbs are rendered in search results.
 */
const BREADCRUMB_LINK_CLASSES = [
    'inline',
    'no-underline',
    'hover:underline',
    'text-xs',
    'font-normal',
    'items-center',
    'contrast-more:underline',
    'contrast-more:decoration-current',
];

/** A section-group, section or variant crumb shown at the start of the breadcrumbs. */
type BreadcrumbContextCrumb = {
    key: string;
    href?: string;
    label: string;
    // Sections, section groups and variants only ever carry an icon, never an emoji.
    icon?: string;
    siblings: BreadcrumbSibling[];
    /**
     * Present only for the variant crumb: the header's variant switcher data, whose dropdown entries
     * resolve to the current page in each variant. Rendered instead of `siblings`.
     */
    variantSwitcher?: { slimSpaces: VariantSpace[]; curPath: string };
};

/** Render a context crumb (section group / section / variant) with its sibling dropdown. */
function ContextCrumb({ crumb }: { crumb: BreadcrumbContextCrumb }) {
    return (
        <BreadcrumbItemDropdown
            href={crumb.href}
            label={crumb.label}
            icon={crumb.icon}
            linkClassName={BREADCRUMB_LINK_CLASSES}
            siblings={crumb.siblings}
        >
            {crumb.variantSwitcher ? (
                <SpacesDropdownMenuItems
                    slimSpaces={crumb.variantSwitcher.slimSpaces}
                    curPath={crumb.variantSwitcher.curPath}
                />
            ) : undefined}
        </BreadcrumbItemDropdown>
    );
}

type SectionNode = SiteSection | SiteSectionGroup;

/**
 * Walk the section tree from the root down to the section with the given id, returning one entry per
 * level (each enclosing section group, then the section) along with that level's siblings. Returns
 * an empty array if the section isn't found.
 */
function findSectionChain(
    list: SiteStructureNode[],
    sectionId: string
): { node: SectionNode; siblings: SiteStructureNode[] }[] {
    for (const item of list) {
        switch (item.object) {
            case 'site-section':
                if (item.id === sectionId) {
                    return [{ node: item, siblings: list }];
                }
                break;
            case 'site-section-group': {
                const nested = findSectionChain(item.children, sectionId);
                if (nested.length > 0) {
                    return [{ node: item, siblings: list }, ...nested];
                }
                break;
            }
            case 'site-external-link':
                break;
            default:
                return assertNever(item, 'Unknown site structure node object type');
        }
    }
    return [];
}

/**
 * The first navigable section within a node — the node itself if it's a section, otherwise the first
 * section found in its (possibly nested) children.
 */
function findFirstSection(node: SectionNode): SiteSection | null {
    switch (node.object) {
        case 'site-section':
            return node;
        case 'site-section-group':
            for (const child of node.children) {
                switch (child.object) {
                    case 'site-section':
                        return child;
                    case 'site-section-group': {
                        const found = findFirstSection(child);
                        if (found) {
                            return found;
                        }
                        break;
                    }
                    case 'site-external-link':
                        break;
                    default:
                        return assertNever(child, 'Unknown site structure node object type');
                }
            }
            return null;
        default:
            return assertNever(node, 'Unknown section node object type');
    }
}

/** Collect the ids of every section and section group in a (visible) section tree. */
function collectSectionNodeIds(list: SiteStructureNode[]): Set<string> {
    const ids = new Set<string>();
    const walk = (nodes: SiteStructureNode[]) => {
        for (const node of nodes) {
            switch (node.object) {
                case 'site-section':
                    ids.add(node.id);
                    break;
                case 'site-section-group':
                    ids.add(node.id);
                    walk(node.children);
                    break;
                case 'site-external-link':
                    break;
                default:
                    assertNever(node, 'Unknown site structure node object type');
            }
        }
    };
    walk(list);
    return ids;
}

/**
 * Resolve a section-tree node to a navigable URL. Sections use their own URL; section groups (which
 * have none of their own) fall back to their first section, so they stay navigable in a dropdown.
 * The URL resolves to the site space matching the current variant (same logic as the section tabs),
 * so switching sections keeps the reader on their current variant.
 */
function getSectionNodeURL(
    context: GitBookSiteContext,
    node: SectionNode,
    asEmbeddable: boolean
): string | undefined {
    const section = findFirstSection(node);
    return section ? findBestTargetURL(context, section, asEmbeddable) : undefined;
}

/**
 * Build the sibling list for a page-level breadcrumb item, from the children of its parent.
 * Only pages with a resolvable path (documents & groups) are navigable, so links and computed pages
 * are skipped, as are hidden pages — except the active page itself, so its own crumb stays marked.
 */
function getPageSiblings(
    context: GitBookSiteContext,
    siblings: RevisionPage[],
    activeId: string
): BreadcrumbSibling[] {
    const result: BreadcrumbSibling[] = [];
    for (const page of siblings) {
        if (page.type !== 'document' && page.type !== 'group') {
            continue;
        }
        if (page.hidden && page.id !== activeId) {
            continue;
        }
        // A group's own URL redirects to its first document, so link straight to it. A group whose
        // subtree has no document resolves to no page, so don't offer it (its path would 404).
        const target = page.type === 'group' ? resolveFirstDocument([page], [])?.page : page;
        if (!target) {
            continue;
        }
        result.push({
            id: page.id,
            title: page.linkTitle || page.title,
            href: context.linker.toPathForPage({ pages: context.revision.pages, page: target }),
            emoji: page.emoji,
            icon: page.icon,
            isActive: page.id === activeId,
        });
    }
    return result;
}

/**
 * Separator rendered between two breadcrumb items.
 */
function BreadcrumbSeparator() {
    return (
        <Icon
            aria-hidden
            icon="chevron-right"
            className="mx-2 inline-flex size-2 text-tint-subtle"
        />
    );
}
