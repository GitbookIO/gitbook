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
import { Card, Link, type LinkInsightsProps } from '@/components/primitives';
import type { GitBookAnyContext } from '@/lib/context';
import { getOpenAPIOperationPageProps } from '@/lib/openapi/computedSourceProps';
import { resolveContentRef } from '@/lib/references';
import { type ClassValue, tcls } from '@/lib/tailwind';

type SubPagesDisplay = 'list' | 'cards';

interface ResolvedSubPage {
    page: RevisionPage;
    href: string;
    insights?: LinkInsightsProps['insights'];
    /** Visible sub-pages of the page, only resolved when the list is nested. */
    children: ResolvedSubPage[];
}

const CARD_STYLE: ClassValue = [
    'ring-1',
    'ring-tint-subtle',
    'rounded-sm',
    'straight-corners:rounded-none',
    'circular-corners:rounded-2xl',
    'p-5',
];

/**
 * The sub-pages of a page that the navigation shows: hidden ones are left out.
 */
export function getVisibleSubPages(page: RevisionPage): RevisionPage[] {
    if (page.type !== RevisionPageType.Document && page.type !== RevisionPageType.Group) {
        return [];
    }

    return page.pages.filter((child) =>
        child.type === RevisionPageType.Document ? !child.hidden : true
    );
}

export async function Pages(props: BlockProps<DocumentBlockPages>) {
    const { block, context, style } = props;
    const { contentContext } = context;

    if (!contentContext || !('page' in contentContext)) {
        return null;
    }

    const pages = getVisibleSubPages(contentContext.page);
    if (pages.length === 0) {
        return null;
    }

    return (
        <SubPagesList
            {...getCommentAnchorProps(context, block.key)}
            pages={pages}
            context={contentContext}
            display={block.data?.display === 'cards' ? 'cards' : 'list'}
            nested={block.data?.nested === true}
            style={style}
        />
    );
}

/**
 * Links to sub-pages, shown by the pages block and in place of an empty page.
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
                ) : entry.children.length > 0 ? (
                    <div key={entry.page.id} className="flex flex-col gap-3">
                        <SubPageTile entry={entry} />
                        <NestedSubPages entries={entry.children} style="ml-5" />
                    </div>
                ) : (
                    <SubPageTile key={entry.page.id} entry={entry} />
                )
            )}
        </div>
    );
}

/**
 * A compact link to a sub-page, as an empty page has always shown them.
 */
function SubPageTile(props: { entry: ResolvedSubPage }) {
    const { page, href, insights } = props.entry;

    return (
        <Card
            title={page.linkTitle || page.title}
            leadingIcon={<SubPageIcon page={page} />}
            href={href}
            insights={insights}
        />
    );
}

/**
 * A card for a sub-page, with its description and, when nested, its own sub-pages.
 */
function SubPageCard(props: { entry: ResolvedSubPage }) {
    const { page, href, insights, children } = props.entry;
    const description = page.type === RevisionPageType.Document ? page.description : undefined;

    const header = (
        <>
            <SubPageIcon page={page} />
            <span className="flex flex-col gap-1">
                <span className="font-semibold transition-colors group-hover:text-primary">
                    {page.linkTitle || page.title}
                </span>
                {description ? (
                    <span className="line-clamp-2 text-sm text-tint">{description}</span>
                ) : null}
            </span>
        </>
    );

    // Links can't nest, so a card listing sub-pages links from its header instead.
    if (children.length > 0) {
        return (
            <div className={tcls(CARD_STYLE, 'flex', 'flex-col', 'gap-3')}>
                <Link href={href} insights={insights} className="group flex flex-col gap-3">
                    {header}
                </Link>
                <NestedSubPages entries={children} />
            </div>
        );
    }

    return (
        <Link
            href={href}
            insights={insights}
            className={tcls(
                CARD_STYLE,
                'group',
                'flex',
                'flex-col',
                'gap-3',
                'transition-shadow',
                'hover:ring-primary-hover'
            )}
        >
            {header}
        </Link>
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
    return entries.filter((entry): entry is ResolvedSubPage => entry !== null);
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
        href: context.linker.toPathForPage({ pages: context.revision.pages, page }),
        children: nested ? await resolveSubPages(getVisibleSubPages(page), context, nested) : [],
    };
}
