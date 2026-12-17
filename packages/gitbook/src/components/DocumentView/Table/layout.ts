import type { DocumentBlockTable, DocumentTableViewGrid } from '@gitbook/api';

import type { BlockProps } from '../Block';
import {
    type TableCellMergeLayout,
    getMergedCellWidth,
    getTableCellAlignment,
    getTableCellMerge,
} from './cellMerges';
import type { TableHeaderCell } from './headerSpans';
import type { TableRecordKV } from './search';
import { getCellBackgroundClassName } from './utils';
import { tcls } from '@/lib/tailwind';

export function hasVisibleHeader({
    block,
    view,
    headerCells,
}: {
    block: DocumentBlockTable;
    view: DocumentTableViewGrid;
    headerCells: readonly TableHeaderCell[];
}): boolean {
    return (
        !view.hideHeader &&
        // Titles hidden under a header span don't count.
        headerCells.some(
            ({ column }) => (block.data.definition[column]?.title.trim().length ?? 0) > 0
        )
    );
}

/**
 * Whether the first column stays pinned while the table scrolls horizontally.
 * Not when a visible header spans from it: its title can't stay pinned with the first column
 * alone, so the header and the body scroll together instead.
 */
export function hasStickyFirstColumn(props: {
    block: DocumentBlockTable;
    view: DocumentTableViewGrid;
    headerCells: readonly TableHeaderCell[];
    context: Pick<BlockProps<DocumentBlockTable>['context'], 'mode'>;
}): boolean {
    const { view, headerCells, context } = props;
    if (context.mode === 'print' || view.stickyFirstColumn !== true) {
        return false;
    }

    const spansFromFirstColumn = (headerCells[0]?.columns.length ?? 0) > 1;
    return !spansFromFirstColumn || !hasVisibleHeader(props);
}

/* Columns are sized in 3 ways:
     1. Set to auto-size by default, these columns share the available width
     2. Explicitly set by the user by dragging column separator (we then turn off auto-size)
     3. Auto-size is turned off without setting a width, we then default to a fixed width of 100px
*/
export function getViewGridLayout({
    view,
    mode,
}: {
    view: DocumentTableViewGrid;
    mode: BlockProps<DocumentBlockTable>['context']['mode'];
}) {
    const columnWidths = mode === 'print' ? undefined : view.columnWidths;
    const autoSizedColumns = view.columns.filter((column) => !columnWidths?.[column]);
    const fixedColumns = view.columns.filter((column) => columnWidths?.[column]);
    const tableWidth = autoSizedColumns.length > 0 ? 'w-full' : 'w-fit';

    return {
        columnWidths,
        autoSizedColumns,
        fixedColumns,
        tableWidth,
    };
}

export const getColumnWidth = ({
    column,
    columnWidths,
    autoSizedColumns,
    fixedColumns,
}: {
    column: string;
    columnWidths: Record<string, number> | undefined;
    autoSizedColumns: string[];
    fixedColumns: string[];
}) => {
    const columnWidth = columnWidths?.[column];

    /* Column was explicitly set by user or user turned off auto-sizing (in that case, columnWidth should've also been set to 100px) */
    if (columnWidth) return `${columnWidth}px`;

    return getAutoColumnWidth({ columnWidths, autoSizedColumns, fixedColumns });
};

/**
 * The width shared by every auto-sized column of a grid.
 */
export function getAutoColumnWidth({
    columnWidths,
    autoSizedColumns,
    fixedColumns,
}: {
    columnWidths: Record<string, number> | undefined;
    autoSizedColumns: string[];
    fixedColumns: string[];
}) {
    /* Fallback minimum width for columns, so the columns don't become unreadable from being too narrow and instead table will become scrollable. */
    const minAutoColumnWidth = '100px';

    const totalFixedWidth = fixedColumns.reduce((sum, col) => {
        return sum + (columnWidths?.[col] || 0);
    }, 0);

    /* Column should use auto-sizing, which means it grows to fill available space */
    const availableWidth = `calc((100% - ${totalFixedWidth}px) / ${autoSizedColumns.length})`;
    return `clamp(${minAutoColumnWidth}, ${availableWidth}, 100%)`;
}

export interface RecordRowCell {
    column: string;
    /** Set on a horizontally merged cell. */
    colSpan?: number;
    /** Set when the cell's width differs from the one the row group sets for auto-sized cells. */
    width?: string;
    className: string;
    alignment?: ReturnType<typeof getTableCellAlignment>;
    isMerged: boolean;
}

/**
 * The cells a grid row renders, shared by its React and static HTML renderings.
 */
export function getRecordRowCells(props: {
    block: DocumentBlockTable;
    view: DocumentTableViewGrid;
    headerCells: readonly TableHeaderCell[];
    context: Pick<BlockProps<DocumentBlockTable>['context'], 'mode'>;
    cellMergeLayout: TableCellMergeLayout;
    record: TableRecordKV;
    columnWidths: Record<string, number> | undefined;
    autoSizedColumns: string[];
    fixedColumns: string[];
    autoColumnWidth: string;
}): RecordRowCell[] {
    const { block, view, cellMergeLayout, record, columnWidths, autoSizedColumns, fixedColumns } =
        props;
    const stickyFirstColumn = hasStickyFirstColumn(props);
    const firstVisibleColumn = view.columns[0];

    return view.columns.flatMap((column) => {
        const cellMerge = getTableCellMerge(cellMergeLayout, record[0], column);
        if (cellMerge && !cellMerge.isAnchor) {
            return [];
        }

        const renderedColumns = cellMerge?.merge.columns ?? [column];
        const columnWidth =
            getMergedCellWidth(
                renderedColumns.map((mergedColumn) =>
                    getColumnWidth({
                        column: mergedColumn,
                        columnWidths,
                        autoSizedColumns,
                        fixedColumns,
                    })
                )
            ) || '100px';
        const definition = block.data.definition[column];

        const cell: RecordRowCell = {
            column,
            className: tcls(
                'table-grid-cell',
                stickyFirstColumn && column === firstVisibleColumn
                    ? 'table-grid-cell-sticky'
                    : undefined,
                getCellBackgroundClassName(record[1], column)
            ),
            isMerged: Boolean(cellMerge),
        };
        if (cellMerge) {
            cell.colSpan = cellMerge.merge.colSpan;
        }
        if (columnWidth !== props.autoColumnWidth) {
            cell.width = columnWidth;
        }
        if (definition) {
            cell.alignment = getTableCellAlignment(definition, cellMerge?.merge);
        }
        return [cell];
    });
}
