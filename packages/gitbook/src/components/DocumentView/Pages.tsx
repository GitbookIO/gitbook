import {
    // @ts-expect-error -- `DocumentBlockPages` isn't in the pinned @gitbook/api yet; remove when bumping it.
    type DocumentBlockPages,
    type RevisionPage,
    RevisionPageType,
    SiteInsightsLinkPosition,
} from '@gitbook/api';
import { OpenAPIMethodBadge } from '@gitbook/react-openapi';

import { PageIcon } from '../PageIcon';
import type { BlockProps } from './Block';
import { getCommentAnchorProps } from './utils';
import { Card, Link, LinkBox, type LinkInsightsProps, LinkOverlay } from '@/components/primitives';
import { CardStyles } from '@/components/primitives/styles';
import type { GitBookAnyContext } from '@/lib/context';
import { getOpenAPIOperationPageProps } from '@/lib/openapi/computedSourceProps';
import { getVisibleSubPages, resolveFirstDocument } from '@/lib/pages';
import { resolveContentRef } from '@/lib/references';
import { type ClassValue, tcls } from '@/lib/tailwind';
import { filterOutNullable } from '@/lib/typescript';

type SubPagesDisplay = 'list' | 'cards';

interface ResolvedSubPage {
    page: RevisionPage;
    href: string;
    insights?: LinkInsightsProps['insights'];
    /** Visible sub-pages of the page, only resolved when the list is nested. */
    children: ResolvedSubPage[];
}

export async function Pages(props: BlockProps<DocumentBlockPages>) {
    const { block, context, style } = props;
    const { contentContext } = context;

    if (!contentContext || !('page' in contentContext)) {
        return null;
    }

    return (
        <SubPagesList
            {...getCommentAnchorProps(context, block.key)}
            pages={getVisibleSubPages(contentContext.page)}
            context={contentContext}
            display={block.data?.display === 'cards' ? 'cards' : 'list'}
            nested={block.data?.nested === true}
            style={style}
        />
    );
}

/**
 * Links to sub-pages, as a list or as cards.
 */
export async function SubPagesList(props: {
    pages: RevisionPage[];
    context: GitBookAnyContext;
    display: SubPagesDisplay;
    /** Whether to also list the sub-pages of each sub-page, at every level. */
    nested: boolean;
    style?: ClassValue;
    'data-block-key'?: string;
}) {
    const { pages, context, display, nested, style, ...rest } = props;
    const entries = await resolveSubPages(pages, context, nested);

    if (entries.length === 0) {
        return null;
    }

    return (
        <div
            {...rest}
            className={tcls(
                'grid',
                'gap-4',
                'grid-cols-1',
                'sm:grid-cols-2',
                'md:layout-wide:grid-cols-3',
                style
            )}
        >
            {entries.map((entry) =>
                display === 'cards' ? (
                    <SubPageCard key={entry.page.id} entry={entry} />
                ) : (
                    <SubPageTile key={entry.page.id} entry={entry} />
                )
            )}
        </div>
    );
}

/**
 * A compact link to a sub-page.
 */
function SubPageTile(props: { entry: ResolvedSubPage }) {
    const { page, href, insights, children } = props.entry;

    const tile = (
        <Card
            title={page.linkTitle || page.title}
            leadingIcon={<SubPageIcon page={page} />}
            href={href}
            insights={insights}
        />
    );

    if (children.length === 0) {
        return tile;
    }

    return (
        <div className="flex flex-col gap-3">
            {tile}
            <NestedSubPages entries={children} style="ml-5" />
        </div>
    );
}

/**
 * A card for a sub-page, with its description and, when nested, its own sub-pages.
 */
function SubPageCard(props: { entry: ResolvedSubPage }) {
    const { page, href, insights, children } = props.entry;
    const description = page.type === RevisionPageType.Document ? page.description : undefined;

    // An overlay rather than a wrapping link, so the nested sub-pages can link too.
    return (
        <LinkBox
            className={tcls(
                CardStyles,
                'flex-col',
                'items-stretch',
                'justify-start',
                'gap-3',
                'p-5'
            )}
        >
            <LinkOverlay href={href} insights={insights} />
            <SubPageIcon page={page} />
            <span className="flex flex-col gap-1">
                <span className="font-semibold transition-colors group-hover:text-primary">
                    {page.linkTitle || page.title}
                </span>
                {description ? (
                    <span className="line-clamp-2 text-sm text-tint">{description}</span>
                ) : null}
            </span>
            {children.length > 0 ? <NestedSubPages entries={children} /> : null}
        </LinkBox>
    );
}

/**
 * Sub-pages at every level, as an indented list of links.
 */
function NestedSubPages(props: { entries: ResolvedSubPage[]; style?: ClassValue }) {
    const { entries, style } = props;

    return (
        <ul
            className={tcls(
                'flex',
                'flex-col',
                'gap-1',
                'border-l',
                'border-tint-subtle',
                'pl-3',
                'text-sm',
                style
            )}
        >
            {entries.map((entry) => (
                <li key={entry.page.id} className="flex flex-col gap-1">
                    <Link
                        href={entry.href}
                        insights={entry.insights}
                        // A whole subtree can be listed: prefetching every page of it is too much.
                        prefetch={false}
                        className="text-tint transition-colors hover:text-primary"
                    >
                        {entry.page.linkTitle || entry.page.title}
                    </Link>
                    {entry.children.length > 0 ? <NestedSubPages entries={entry.children} /> : null}
                </li>
            ))}
        </ul>
    );
}

function SubPageIcon(props: { page: RevisionPage }) {
    const { page } = props;
    const openAPIOperation =
        page.type === RevisionPageType.Document ? getOpenAPIOperationPageProps(page) : null;

    return openAPIOperation ? (
        <span className="page-card-method min-w-13 flex shrink-0">
            <OpenAPIMethodBadge method={openAPIOperation.method} short className="w-full" />
        </span>
    ) : (
        <PageIcon page={page} style={['text-base', 'text-tint']} />
    );
}

async function resolveSubPages(
    pages: RevisionPage[],
    context: GitBookAnyContext,
    nested: boolean
): Promise<ResolvedSubPage[]> {
    const entries = await Promise.all(pages.map((page) => resolveSubPage(page, context, nested)));
    return entries.filter(filterOutNullable);
}

async function resolveSubPage(
    page: RevisionPage,
    context: GitBookAnyContext,
    nested: boolean
): Promise<ResolvedSubPage | null> {
    if (page.type === RevisionPageType.Computed) {
        throw new Error('Unexpected computed page, it should have been computed in the API');
    }

    if (page.type === RevisionPageType.Link) {
        const resolved = await resolveContentRef(page.target, context);
        if (!resolved) {
            return null;
        }

        return {
            page,
            href: resolved.href,
            insights: {
                type: 'link_click',
                link: { target: page.target, position: SiteInsightsLinkPosition.Content },
            },
            children: [],
        };
    }

    return {
        page,
        href: context.linker.toPathForPage({
            pages: context.revision.pages,
            // A group's own URL redirects to its first document, so link straight to it.
            page:
                page.type === RevisionPageType.Group
                    ? (resolveFirstDocument([page], [])?.page ?? page)
                    : page,
        }),
        children: nested ? await resolveSubPages(getVisibleSubPages(page), context, nested) : [],
    };
}
