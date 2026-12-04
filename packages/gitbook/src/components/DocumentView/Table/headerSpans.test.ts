import { describe, expect, it } from 'bun:test';

import type { DocumentBlockTable, DocumentTableViewGrid } from '@gitbook/api';

import { getTableHeaderCells } from './headerSpans';

const COLUMN_ORDER = ['a', 'b', 'c', 'd'];

function createTable(
    headerSpans?: unknown,
    options: { columns?: string[]; definitions?: string[] } = {}
) {
    const columns = options.columns ?? COLUMN_ORDER;
    const definitions = options.definitions ?? columns;
    const view = {
        type: 'grid',
        columns,
        ...(headerSpans !== undefined ? { headerSpans } : {}),
    } as unknown as DocumentTableViewGrid;
    const block = {
        data: {
            view,
            records: {},
            definition: Object.fromEntries(
                definitions.map((column) => [
                    column,
                    { id: column, title: column, type: 'text', textAlignment: 'left' },
                ])
            ),
        },
    } as unknown as DocumentBlockTable;
    return { block, view };
}

function getCells(headerSpans?: unknown, options?: Parameters<typeof createTable>[1]) {
    const { block, view } = createTable(headerSpans, options);
    return getTableHeaderCells(block, view).map((cell) => cell.columns);
}

describe('getTableHeaderCells', () => {
    it('renders one header per column without spans', () => {
        expect(getCells()).toEqual([['a'], ['b'], ['c'], ['d']]);
        expect(getCells([])).toEqual([['a'], ['b'], ['c'], ['d']]);
    });

    it('shows the anchor title across the columns of a span', () => {
        const { block, view } = createTable([{ column: 'b', colSpan: 3 }]);
        expect(getTableHeaderCells(block, view)).toEqual([
            { column: 'a', columns: ['a'] },
            { column: 'b', columns: ['b', 'c', 'd'] },
        ]);
    });

    it('resolves spans against the visible column order', () => {
        expect(getCells([{ column: 'c', colSpan: 2 }], { columns: ['c', 'a', 'd'] })).toEqual([
            ['c', 'a'],
            ['d'],
        ]);
    });

    it('renders several adjacent spans', () => {
        expect(
            getCells([
                { column: 'c', colSpan: 2 },
                { column: 'a', colSpan: 2 },
            ])
        ).toEqual([
            ['a', 'b'],
            ['c', 'd'],
        ]);
    });

    it('ignores invalid spans', () => {
        for (const span of [
            null,
            'a',
            { column: 'missing', colSpan: 2 },
            { column: 'd', colSpan: 2 },
            { column: 'c', colSpan: 3 },
            { column: 'a', colSpan: 1 },
            { column: 'a', colSpan: 1.5 },
            { column: 'a', colSpan: '2' },
            { column: 'a', colSpan: 51 },
            { column: 1, colSpan: 2 },
            { colSpan: 2 },
        ]) {
            expect(getCells([span])).toEqual([['a'], ['b'], ['c'], ['d']]);
        }
        expect(getCells({ column: 'a', colSpan: 2 })).toEqual([['a'], ['b'], ['c'], ['d']]);
    });

    it('ignores spans over a column without a definition', () => {
        expect(getCells([{ column: 'a', colSpan: 2 }], { definitions: ['a', 'c', 'd'] })).toEqual([
            ['a'],
            ['b'],
            ['c'],
            ['d'],
        ]);
    });

    it('drops every span that overlaps another, keeping the others', () => {
        expect(
            getCells([
                { column: 'a', colSpan: 2 },
                { column: 'b', colSpan: 2 },
            ])
        ).toEqual([['a'], ['b'], ['c'], ['d']]);
        expect(
            getCells([
                { column: 'a', colSpan: 2 },
                { column: 'a', colSpan: 2 },
                { column: 'c', colSpan: 2 },
            ])
        ).toEqual([['a'], ['b'], ['c', 'd']]);
    });
});
