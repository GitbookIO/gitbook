import { describe, expect, it } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';

import type {
    DocumentBlock,
    DocumentBlockTable,
    DocumentInline,
    DocumentTableViewGrid,
    DocumentText,
} from '@gitbook/api';

import type { DocumentContext } from '../DocumentView';
import { Text } from '../Text';
import { createTableCellMergeLayout } from './cellMerges';
import { getTableHeaderCells } from './headerSpans';
import { getAutoColumnWidth, getRecordRowCells, getViewGridLayout } from './layout';
import { type StaticTableLinks, getStaticRecordCellsHtml } from './staticRowHtml';

const externalIcon = {
    viewBox: '0 0 10 10',
    markup: '<path d="M0 0"/>',
    symbolId: 'gb-table-icon-t-ext',
};
const mailtoIcon = {
    viewBox: '0 0 10 10',
    markup: '<path d="M0 0"/>',
    symbolId: 'gb-table-icon-t-mailto',
};
const links: StaticTableLinks = {
    resolved: new Map([
        [
            'https://example.com/?a=1&b="2"',
            { href: 'https://example.com/?a=1&b="2"', external: true },
        ],
        ['mailto:team@example.com', { href: 'mailto:team@example.com', external: true }],
        ['javascript:alert(1)', { href: 'javascript:alert(1)', external: true }],
        ['https://docs.example.com/page', { href: '/page', external: false }],
    ]),
    defaultTarget: '_blank',
    icons: { external: externalIcon, mailto: mailtoIcon },
};
const pageContext: DocumentContext = { mode: 'default', isPageBody: true };

function text(value: string, marks: string[] = []): DocumentText {
    return {
        object: 'text',
        leaves: [{ object: 'leaf', text: value, marks: marks.map((type) => ({ type })) }],
    } as DocumentText;
}

function link(url: string, target?: 'blank' | 'self'): DocumentInline {
    return {
        object: 'inline',
        type: 'link',
        isVoid: false,
        data: { ref: { kind: 'url', url }, target },
        nodes: [text('link')],
    } as unknown as DocumentInline;
}

function paragraph(...nodes: (DocumentText | DocumentInline)[]): DocumentBlock {
    return { object: 'block', type: 'paragraph', data: {}, nodes } as unknown as DocumentBlock;
}

function renderRow(
    options: {
        notes?: DocumentBlock[];
        context?: DocumentContext;
        links?: StaticTableLinks | null;
        cellMerges?: unknown[];
        columnWidths?: Record<string, number>;
        countType?: string;
        statusType?: string;
    } = {}
) {
    const view = {
        type: 'grid',
        columns: ['notes', 'count', 'status'],
        columnWidths: options.columnWidths,
    } as unknown as DocumentTableViewGrid;
    const block = {
        object: 'block',
        type: 'table',
        data: {
            view,
            records: {
                first: {
                    orderIndex: 'a',
                    values: { notes: 'notes-1', count: 3, status: ['done', 'missing'] },
                },
            },
            definition: {
                notes: { id: 'notes', title: 'Notes', type: 'text' },
                count: { id: 'count', title: 'Count', type: options.countType ?? 'number' },
                status: {
                    id: 'status',
                    title: 'Status',
                    type: options.statusType ?? 'select',
                    options: [{ value: 'done', label: '<Done>' }],
                },
            },
            cellMerges: options.cellMerges,
        },
        fragments: [
            {
                object: 'fragment',
                fragment: 'notes-1',
                nodes: options.notes ?? [paragraph(text('Hello'))],
            },
        ],
    } as unknown as DocumentBlockTable;
    const context = options.context ?? pageContext;
    let rowLinks: StaticTableLinks | null = links;
    if (options.links !== undefined) {
        rowLinks = options.links;
    }
    const record = Object.entries(block.data.records)[0]!;
    const { columnWidths, autoSizedColumns, fixedColumns } = getViewGridLayout({
        view,
        mode: context.mode,
    });
    const cells = getRecordRowCells({
        block,
        view,
        context,
        headerCells: getTableHeaderCells(block, view),
        cellMergeLayout: createTableCellMergeLayout(block, ['first']),
        record,
        columnWidths,
        autoSizedColumns,
        fixedColumns,
        autoColumnWidth: getAutoColumnWidth({ columnWidths, autoSizedColumns, fixedColumns }),
    });

    return getStaticRecordCellsHtml({
        block,
        record,
        cells,
        context,
        links: rowLinks,
    });
}

describe('getStaticRecordCellsHtml', () => {
    it('renders text, number and select cells as RecordColumnValue does', () => {
        expect(renderRow({ columnWidths: { count: 80 } })).toBe(
            '<div role="cell"><div class="blocks table-cell-text"><p>Hello</p></div></div>' +
                '<div role="cell" style="--table-column-width:80px"><div class="text-base tabular-nums tracking-tighter">3</div></div>' +
                '<div role="cell"><div><span class="inline-flex gap-2 flex-wrap"><span class="text-sm whitespace-pre rounded-sm py-1 px-2 bg-primary text-primary-strong">&lt;Done&gt;</span></span></div></div>'
        );
    });

    it('renders marks and soft breaks like the Text component', () => {
        const node = {
            object: 'text',
            leaves: [
                { object: 'leaf', text: 'a\nb', marks: [{ type: 'code' }, { type: 'bold' }] },
                {
                    object: 'leaf',
                    text: 'c',
                    marks: [
                        { type: 'color', data: { text: 'default', background: 'yellow' } },
                        { type: 'italic' },
                        { type: 'strikethrough' },
                        { type: 'keyboard' },
                        { type: 'superscript' },
                        { type: 'subscript' },
                    ],
                },
            ],
        } as unknown as DocumentText;
        const html = renderRow({ notes: [paragraph(node)] });

        expect(html).toContain(`<p>${renderToStaticMarkup(<Text text={node} />)}</p>`);
    });

    it('escapes text and attributes', () => {
        const html = renderRow({
            notes: [
                paragraph(text('<script>alert("x")</script> & \'quoted\'')),
                paragraph(link('https://example.com/?a=1&b="2"')),
            ],
        });

        expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; 'quoted'");
        expect(html).toContain('href="https://example.com/?a=1&amp;b=&quot;2&quot;"');
        expect(html).not.toContain('<script>');
    });

    it('renders external links as InlineLink does without a preview', () => {
        const html = renderRow({
            notes: [
                paragraph(
                    link('https://example.com/?a=1&b="2"'),
                    link('https://example.com/?a=1&b="2"', 'self'),
                    link('mailto:team@example.com', 'blank')
                ),
            ],
        });

        expect(html).toContain(
            'target="_blank" rel="noopener noreferrer" data-table-link="">link<svg aria-hidden="true" fill="currentColor" style="overflow:visible" class="gb-icon table-link-icon"><use href="#gb-table-icon-t-ext"/></svg></a>'
        );
        expect(html).toContain('target="_self" data-table-link="">');
        expect(html).toContain(
            'class="table-cell-link" href="mailto:team@example.com" data-table-link="">link<svg aria-hidden="true" fill="currentColor" style="overflow:visible" class="gb-icon table-link-icon-mailto"><use href="#gb-table-icon-t-mailto"/></svg></a>'
        );

        const fallbackHtml = renderRow({
            notes: [paragraph(link('https://example.com/?a=1&b="2"'))],
            links: {
                ...links,
                icons: {
                    external: { url: 'https://icons.example.com/arrow-up-right.svg' },
                    mailto: { url: 'https://icons.example.com/envelope.svg' },
                },
            },
        });
        expect(fallbackHtml).toContain(
            '<span aria-hidden="true" class="gb-icon table-link-icon-mask"></span>'
        );
    });

    it('leaves rows that need the React components to RecordRow', () => {
        const code = {
            object: 'block',
            type: 'code',
            data: {},
            nodes: [],
        } as unknown as DocumentBlock;
        const mention = {
            object: 'inline',
            type: 'mention',
            data: {},
            nodes: [],
        } as unknown as DocumentInline;

        expect(renderRow({ notes: [code] })).toBeNull();
        expect(renderRow({ notes: [paragraph(mention)] })).toBeNull();
        expect(renderRow({ notes: [paragraph(link('javascript:alert(1)'))] })).toBeNull();
        expect(renderRow({ notes: [paragraph(link('https://docs.example.com/page'))] })).toBeNull();
        expect(
            renderRow({ notes: [paragraph(link('https://unresolved.example.com'))] })
        ).toBeNull();
        expect(
            renderRow({ notes: [paragraph(link('https://example.com/?a=1&b="2"'))], links: null })
        ).toBeNull();
        expect(
            renderRow({
                notes: [paragraph(link('https://example.com/?a=1&b="2"'))],
                context: { ...pageContext, withLinkPreviews: true },
            })
        ).toBeNull();
        expect(renderRow({ context: { ...pageContext, withCommentAnchors: true } })).toBeNull();
        expect(renderRow({ statusType: 'users' })).toBeNull();
    });

    it('carries horizontal merges and their width', () => {
        const html = renderRow({
            columnWidths: { notes: 120, count: 80 },
            countType: 'text',
            cellMerges: [{ anchor: { record: 'first', column: 'notes' }, rowSpan: 1, colSpan: 2 }],
        });

        expect(html).toStartWith(
            '<div role="cell" aria-colspan="2" style="--table-column-width:calc(120px + 80px)">'
        );
        expect(html?.match(/role="cell"/g)).toHaveLength(2);
    });
});
