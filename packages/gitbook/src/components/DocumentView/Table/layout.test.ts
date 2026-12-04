import { describe, expect, it } from 'bun:test';

import type { DocumentBlockTable, DocumentTableViewGrid } from '@gitbook/api';

import { getTableHeaderCells } from './headerSpans';
import { hasStickyFirstColumn } from './layout';

const COLUMNS = ['a', 'b', 'c'];

function isSticky(
    view: { stickyFirstColumn?: boolean; hideHeader?: boolean; headerSpans?: unknown },
    mode: 'default' | 'print' = 'default'
) {
    const gridView = { type: 'grid', columns: COLUMNS, ...view } as DocumentTableViewGrid;
    const block = {
        data: {
            view: gridView,
            records: {},
            definition: Object.fromEntries(
                COLUMNS.map((column) => [column, { id: column, title: column, type: 'text' }])
            ),
        },
    } as unknown as DocumentBlockTable;

    return hasStickyFirstColumn({
        block,
        view: gridView,
        headerCells: getTableHeaderCells(block, gridView),
        context: { mode } as Parameters<typeof hasStickyFirstColumn>[0]['context'],
    });
}

describe('hasStickyFirstColumn', () => {
    it('follows the view setting outside print', () => {
        expect(isSticky({ stickyFirstColumn: true })).toBe(true);
        expect(isSticky({ stickyFirstColumn: false })).toBe(false);
        expect(isSticky({})).toBe(false);
        expect(isSticky({ stickyFirstColumn: true }, 'print')).toBe(false);
    });

    it('keeps the first column pinned when a header span starts later', () => {
        expect(
            isSticky({ stickyFirstColumn: true, headerSpans: [{ column: 'b', colSpan: 2 }] })
        ).toBe(true);
    });

    it('unpins the first column under a visible header spanning from it', () => {
        expect(
            isSticky({ stickyFirstColumn: true, headerSpans: [{ column: 'a', colSpan: 2 }] })
        ).toBe(false);
        expect(
            isSticky({
                stickyFirstColumn: true,
                hideHeader: true,
                headerSpans: [{ column: 'a', colSpan: 2 }],
            })
        ).toBe(true);
    });
});
