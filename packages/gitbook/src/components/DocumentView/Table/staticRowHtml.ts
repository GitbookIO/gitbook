import {
    type DocumentBlock,
    type DocumentBlockTable,
    type DocumentInline,
    type DocumentInlineLink,
    type DocumentText,
    type DocumentTextMark,
    TextAlignment,
} from '@gitbook/api';
import type { InlineIconSource } from '@gitbook/icons/IconSources';

import type { DocumentContext } from '../DocumentView';
import type { RecordRowCell } from './layout';
import type { TableRecordKV } from './Table';
import { getColumnAlignment, isStringArray } from './utils';
import { backgroundColorToStyle, textColorToStyle } from '@/lib/colors';
import { getNodeFragmentByName } from '@/lib/document';
import { escapeHTML } from '@/lib/html';
import { tcls } from '@/lib/tailwind';
import { nullIfNever } from '@/lib/typescript';

const NUMBER_CELL_CLASSNAME = 'text-base tabular-nums tracking-tighter';
const SELECT_CELL_LIST_CLASSNAME = 'inline-flex gap-2 flex-wrap';
const SELECT_CELL_OPTION_CLASSNAME =
    'text-sm whitespace-pre rounded-sm py-1 px-2 bg-primary text-primary-strong';
const textCellAlignmentClassNames: Record<ReturnType<typeof getColumnAlignment>, string> = {
    'text-left': '**:text-left text-left',
    'text-center': '**:text-center text-center',
    'text-right': '**:text-right text-right',
};
const CODE_MARK_CLASSNAME = tcls(
    'py-px',
    'px-1.5',
    'min-w-6.5',
    'justify-center',
    'items-center',
    'leading-normal',
    'ring-1',
    'ring-inset',
    'ring-tint',
    'bg-tint',
    'rounded-sm',
    'text-[.875em]',
    'leading-[calc(max(1.20em,1.25rem))]',
    'break-words',
    'hyphens-none'
);

export type StaticTableIcon = (InlineIconSource & { symbolId: string }) | { url: string };

/**
 * What the static rows of a table need to render external links like `InlineLink` does.
 */
export interface StaticTableLinks {
    /** Resolved URL references of the table, by URL. */
    resolved: ReadonlyMap<string, { href: string; external?: boolean } | null>;
    /** Target of links without their own, from the site's external links setting. */
    defaultTarget: '_blank' | undefined;
    icons: { external: StaticTableIcon; mailto: StaticTableIcon };
}

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

function hasBackgroundPageCover(context: DocumentContext): boolean {
    if (!context.isPageBody) {
        return false;
    }
    const contentContext = context.contentContext;
    if (!contentContext || !('page' in contentContext)) {
        return false;
    }
    const { page } = contentContext;
    return Boolean(page.cover && page.layout.cover && page.layout.coverSize === 'background');
}

/**
 * Render the cells of a grid row as HTML, for a row whose cells hold only plain content: text
 * paragraphs with marks and external links, numbers and select options. The markup matches what
 * `RecordColumnValue` renders for them. Returns null when any cell needs the React components.
 *
 * A large table renders most of its rows this way, so that each row is one element in the
 * server render rather than dozens.
 */
export function getStaticRecordCellsHtml(input: {
    block: DocumentBlockTable;
    record: TableRecordKV;
    cells: RecordRowCell[];
    context: DocumentContext;
    links: StaticTableLinks | null;
}): string | null {
    const { cells, context } = input;
    if (context.withCommentAnchors) {
        return null;
    }

    let html = '';
    for (const cell of cells) {
        const value = getStaticCellValueHtml({ ...input, cell });
        if (value === null) {
            return null;
        }

        let attributes = ' role="cell"';
        if (cell.colSpan) {
            attributes += ` aria-colspan="${cell.colSpan}"`;
        }
        if (cell.width) {
            attributes += ` style="--table-column-width:${escapeHTML(cell.width)}"`;
        }
        if (cell.className !== 'table-grid-cell') {
            attributes += ` class="${escapeHTML(cell.className)}"`;
        }
        html += `<div${attributes}>${value}</div>`;
    }

    return html;
}

function getStaticCellValueHtml(input: {
    block: DocumentBlockTable;
    record: TableRecordKV;
    cell: RecordRowCell;
    context: DocumentContext;
    links: StaticTableLinks | null;
}): string | null {
    const { block, record, cell } = input;
    const definition = block.data.definition[cell.column];
    if (!definition || !cell.alignment) {
        return '';
    }

    const value = record[1].values[cell.column];
    switch (definition.type) {
        case 'number':
            if (typeof value !== 'number') {
                return '';
            }
            return `<div class="${NUMBER_CELL_CLASSNAME}">${escapeHTML(`${value}`)}</div>`;
        case 'select': {
            if (!isStringArray(value)) {
                return '';
            }
            let options = '';
            for (const selectId of value) {
                const option = definition.options.find((option) => option.value === selectId);
                if (option) {
                    options += `<span class="${SELECT_CELL_OPTION_CLASSNAME}">${escapeHTML(option.label)}</span>`;
                }
            }
            return `<div><span class="${SELECT_CELL_LIST_CLASSNAME}">${options}</span></div>`;
        }
        case 'text': {
            if (typeof value !== 'string') {
                return '';
            }
            const { verticalAlignment, horizontalAlignment } = cell.alignment;
            const fragment = getNodeFragmentByName(block, value);
            if (!fragment) {
                return `<div class="w-full ${verticalAlignment}"></div>`;
            }

            let blocks = '';
            for (const node of fragment.nodes) {
                const paragraph = getStaticParagraphHtml(node, input);
                if (paragraph === null) {
                    return null;
                }
                blocks += paragraph;
            }

            let className = 'blocks table-cell-text';
            if (verticalAlignment !== 'self-center') {
                className += ` ${verticalAlignment}`;
            }
            if (horizontalAlignment !== 'text-left') {
                className += ` ${textCellAlignmentClassNames[horizontalAlignment]}`;
            }
            return `<div class="${className}">${blocks}</div>`;
        }
        default:
            return null;
    }
}

function getStaticParagraphHtml(
    node: DocumentBlock,
    input: { context: DocumentContext; links: StaticTableLinks | null }
): string | null {
    if (node.type !== 'paragraph') {
        return null;
    }

    let inlines = '';
    for (const inline of node.nodes) {
        const html = getStaticInlineHtml(inline, input);
        if (html === null) {
            return null;
        }
        inlines += html;
    }

    const coverAware = hasBackgroundPageCover(input.context);
    let alignClass = '';
    if (node.data?.align === TextAlignment.Center) {
        alignClass = 'gb-align-center';
    } else if (node.data?.align === TextAlignment.End) {
        alignClass = 'gb-align-end';
    }
    let attributes = '';
    if (coverAware) {
        attributes += ' data-cover-aware-text=""';
        if (alignClass) {
            attributes += ` class="paragraph ${alignClass}"`;
        } else {
            attributes += ' class="paragraph"';
        }
    } else if (alignClass) {
        attributes += ` class="${alignClass}"`;
    }
    return `<p${attributes}>${inlines}</p>`;
}

function getStaticInlineHtml(
    node: DocumentText | DocumentInline,
    input: { context: DocumentContext; links: StaticTableLinks | null }
): string | null {
    if (node.object === 'text') {
        return getStaticTextHtml(node);
    }
    if (node.type === 'link') {
        return getStaticLinkHtml(node, input);
    }
    return null;
}

interface MarkElement {
    tag: 'strong' | 'i' | 's' | 'kbd' | 'sup' | 'sub' | 'code' | 'span';
    className?: string;
    highlight?: '';
}

function sortMarks(marks: DocumentTextMark[]): DocumentTextMark[] {
    return [...marks].sort((a, b) => {
        let aOrder = 0;
        if (a.type === 'code') {
            aOrder = 1;
        }
        let bOrder = 0;
        if (b.type === 'code') {
            bOrder = 1;
        }
        return aOrder - bOrder;
    });
}

function getMarkElement(mark: DocumentTextMark): MarkElement | null {
    switch (mark.type) {
        case 'bold':
            return { tag: 'strong', className: 'font-bold' };
        case 'italic':
            return { tag: 'i', className: 'font-italic' };
        case 'strikethrough':
            return { tag: 's', className: 'line-through' };
        case 'keyboard':
            return { tag: 'kbd', className: 'rounded-xs border border-b-2 px-1 font-mono' };
        case 'superscript':
            return { tag: 'sup' };
        case 'subscript':
            return { tag: 'sub' };
        case 'code':
            return { tag: 'code', className: CODE_MARK_CLASSNAME };
        case 'color': {
            const element: MarkElement = {
                tag: 'span',
                className: tcls([
                    textColorToStyle[mark.data.text ?? 'default'],
                    backgroundColorToStyle[mark.data.background ?? 'default'],
                ]),
            };
            if (mark.data.background && mark.data.background !== 'default') {
                element.highlight = '';
            }
            return element;
        }
        default:
            return nullIfNever(mark);
    }
}

function getStaticTextHtml(text: DocumentText): string {
    let html = '';
    for (const leaf of text.leaves) {
        let leafHtml = escapeHTML(leaf.text).replaceAll('\n', '\n<span class="basis-full"></span>');
        for (const mark of sortMarks(leaf.marks)) {
            const element = getMarkElement(mark);
            if (!element) {
                continue;
            }
            let attributes = '';
            if (element.highlight !== undefined) {
                attributes += ' data-highlight=""';
            }
            if (element.className) {
                attributes += ` class="${element.className}"`;
            }
            leafHtml = `<${element.tag}${attributes}>${leafHtml}</${element.tag}>`;
        }
        html += leafHtml;
    }
    return html;
}

/**
 * An external link, as `InlineLink` renders it without a preview. Anything else, or a URL that
 * isn't plainly http(s) or mailto, renders through `InlineLink`.
 */
function getStaticLinkHtml(
    inline: DocumentInlineLink,
    input: { context: DocumentContext; links: StaticTableLinks | null }
): string | null {
    const { context, links } = input;
    if (
        !links ||
        context.withLinkPreviews ||
        !context.isPageBody ||
        inline.data.ref.kind !== 'url'
    ) {
        return null;
    }

    const resolved = links.resolved.get(inline.data.ref.url);
    if (!resolved?.external || !URL.canParse(resolved.href)) {
        return null;
    }
    const protocol = new URL(resolved.href).protocol;
    if (!SAFE_LINK_PROTOCOLS.has(protocol)) {
        return null;
    }

    let children = '';
    for (const node of inline.nodes) {
        if (node.object !== 'text') {
            return null;
        }
        children += getStaticTextHtml(node);
    }

    let attributes = ` class="table-cell-link" href="${escapeHTML(resolved.href)}"`;
    let icon: string;
    if (protocol === 'mailto:') {
        icon = getIconHtml(links.icons.mailto, 'mailto');
    } else {
        let target: '_blank' | '_self' | undefined = links.defaultTarget;
        if (inline.data.target === 'blank') {
            target = '_blank';
        } else if (inline.data.target === 'self') {
            target = '_self';
        }
        if (target) {
            attributes += ` target="${target}"`;
        }
        if (target === '_blank') {
            attributes += ' rel="noopener noreferrer"';
        }
        icon = getIconHtml(links.icons.external, 'external');
    }

    return `<a${attributes} data-table-link="">${children}${icon}</a>`;
}

/** Reference a table-level SVG symbol or masked icon variable defined once on the table. */
function getIconHtml(source: StaticTableIcon, kind: 'external' | 'mailto'): string {
    if ('symbolId' in source) {
        let iconClass = 'table-link-icon';
        if (kind === 'mailto') {
            iconClass = 'table-link-icon-mailto';
        }
        return `<svg aria-hidden="true" fill="currentColor" style="overflow:visible" class="gb-icon ${iconClass}"><use href="#${escapeHTML(source.symbolId)}"/></svg>`;
    }
    let maskClass = 'table-link-icon-mask';
    if (kind === 'mailto') {
        maskClass = 'table-link-icon-mailto-mask';
    }
    return `<span aria-hidden="true" class="gb-icon ${maskClass}"></span>`;
}
