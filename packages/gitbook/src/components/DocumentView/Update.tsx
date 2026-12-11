import { assertNever } from 'assert-never';
import { assert } from 'ts-essentials';

import {
    DocumentBlockUpdatesDateDisplay,
    type DocumentBlockUpdate,
    type DocumentBlockUpdates,
} from '@gitbook/api';

import { Tag } from '../Tag';
import type { BlockProps } from './Block';
import { Blocks } from './Blocks';
import { FilteredUpdate } from './UpdatesFilter';
import {
    getFullDateFormatter,
    getNumericDateFormatter,
    getShortDateFormatter,
} from '@/components/utils/dates';
import { getContentLocale } from '@/intl/server';
import { getRevisionTags, resolveBlockTags } from '@/lib/tags';
import { tcls } from '@/lib/tailwind';

// The date sits on top of the content, and moves to a side column only once the updates block
// (the closest `@container`) is as wide as the default content width. Mirrored in `SkeletonUpdate`.
const UPDATE_LAYOUT_STYLE = 'relative flex flex-col gap-3 @3xl:flex-row @3xl:gap-6';

// Without a date, tags sit on top of the content at every width.
const UPDATE_LAYOUT_STYLE_DATE_HIDDEN = 'relative flex flex-col gap-3';

// Sized to fit the longest date of each format in most locales.
const DATE_COLUMN_WIDTH = {
    full: '@3xl:w-36',
    short: '@3xl:w-30',
    numeric: '@3xl:w-24',
} as const;

export function Update(props: BlockProps<DocumentBlockUpdate>) {
    const { block, style, ancestorBlocks, ...contextProps } = props;

    // Get the parent Updates block to retrieve properties from
    const parentUpdates = ancestorBlocks.find(
        (ancestor): ancestor is DocumentBlockUpdates => ancestor.type === 'updates'
    );

    if (!parentUpdates) {
        assert(parentUpdates, 'Parent updates block should exist');
        return null;
    }

    // Get the date for this Update block and parse it to a Date object
    const date = block.data.date;
    const parsedDate = parseISODate(date);

    if (!parsedDate) {
        assert(date, 'Date should exist on Update block');
        return null;
    }

    // Then get the format from the parent Updates block and use that format
    const dateFormat = parentUpdates.data?.format ?? 'full';
    const { contentContext } = contextProps.context;
    // Follow the site language even when it's only set in the site customization.
    const locale = contentContext ? getContentLocale(contentContext) : undefined;
    const dateFormatter = getDateFormatter(dateFormat, locale);
    const dateHidden = parentUpdates.data?.dateDisplay === DocumentBlockUpdatesDateDisplay.Hidden;

    // Resolve tags from the block data using revision-level tag definitions
    const revisionTags = getRevisionTags(contextProps.context.contentContext?.revision);
    const resolvedTags = resolveBlockTags(block.data.tags, revisionTags);
    const tags =
        resolvedTags.length > 0 ? (
            <div className={tcls('flex flex-wrap gap-1.5', !dateHidden && '@3xl:mt-2')}>
                {resolvedTags.map((tag) => (
                    <Tag key={tag.slug} tag={tag} />
                ))}
            </div>
        ) : null;

    return (
        <FilteredUpdate
            tagSlugs={resolvedTags.map((tag) => tag.slug)}
            className={tcls(
                dateHidden ? UPDATE_LAYOUT_STYLE_DATE_HIDDEN : UPDATE_LAYOUT_STYLE,
                style
            )}
        >
            {dateHidden ? (
                tags
            ) : (
                <div
                    className={tcls(
                        'flex flex-wrap items-center gap-x-3 gap-y-2',
                        // 0px fallback prevents flicker and flaky tests before JS sets the variable.
                        '@3xl:block @3xl:h-fit @3xl:shrink-0 @3xl:sticky @3xl:top-[calc(var(--toc-top-offset,0px)+8px)]!',
                        DATE_COLUMN_WIDTH[dateFormat]
                    )}
                >
                    <time
                        // Adding a dateTime attribute for accessibility (and SEO)
                        dateTime={date}
                        className="inline-flex items-center text-sm font-medium tracking-wide text-neutral-10"
                    >
                        {dateFormatter.format(parsedDate)}
                    </time>
                    {tags}
                </div>
            )}
            <Blocks
                {...contextProps}
                nodes={block.nodes}
                ancestorBlocks={[...ancestorBlocks, block]}
                style="flex min-w-0 flex-1 flex-col [&>*+*]:mt-5 [&>*:first-child]:!pt-0"
            />
        </FilteredUpdate>
    );
}

function getDateFormatter(format: 'numeric' | 'full' | 'short', locale: string | undefined) {
    switch (format) {
        case 'short':
            return getShortDateFormatter(locale);
        case 'numeric':
            return getNumericDateFormatter(locale);
        case 'full':
            return getFullDateFormatter(locale);
        default:
            assertNever(format);
    }
}

/**
 * Parse an ISO date string into a Date object.
 */
function parseISODate(value: string): Date | undefined {
    if (!value) {
        return undefined;
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
}
