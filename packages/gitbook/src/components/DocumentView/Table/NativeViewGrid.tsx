import { getCommentCellProps } from '../utils';
import { getTableCellAlignment, getTableCellMerge } from './cellMerges';
import { getHeaderColSpan } from './headerSpans';
import {
    getColumnWidth,
    getViewGridLayout,
    hasStickyFirstColumn,
    hasVisibleHeader,
} from './layout';
import { RecordColumnValue } from './RecordColumnValue';
import { StickyViewGrid } from './StickyViewGrid';
import type { TableGridViewProps } from './Table';
import { TableHoverTable } from './TableHoverTable';
import { getCellBackgroundClassName, getColumnAlignment, type VerticalAlignment } from './utils';
import { tcls } from '@/lib/tailwind';

/** Semantic table renderer used when a cell spans multiple records. */
export function NativeViewGrid(props: TableGridViewProps) {
    const { view, context, style } = props;
    const { tableWidth } = getViewGridLayout({
        view,
        mode: context.mode,
    });
    const tableContainerClassName = tableWidth === 'w-full' ? 'min-w-full w-fit' : tableWidth;
    const withHeader = hasVisibleHeader(props);
    const withStickyHeader = withHeader && context.mode !== 'print' && view.stickyHeader === true;
    const withStickyFirstColumn = hasStickyFirstColumn(props);
    const header = withHeader ? (
        <NativeViewGridHeader
            {...props}
            stickyHeader={withStickyHeader}
            stickyFirstColumn={withStickyFirstColumn}
            className={tcls(
                withStickyHeader
                    ? [
                          'mb-0 border-t border-r border-l',
                          'group-data-[scrollable=false]/table:mb-1',
                          'group-data-[scrollable=false]/table:rounded-b-lg',
                          'group-data-[scrollable=true]/table:border-t-0',
                          'group-data-[scrollable=true]/table:border-x-0',
                      ]
                    : undefined
            )}
        />
    ) : undefined;
    const body = (
        <NativeViewGridBody
            {...props}
            withHeader={withHeader}
            stickyFirstColumn={withStickyFirstColumn}
        />
    );

    if (withStickyHeader || withStickyFirstColumn) {
        return (
            <StickyViewGrid
                className={tcls(style, 'relative mx-auto grid w-full min-w-0')}
                stickyHeader={withStickyHeader}
                tableClassName={tableContainerClassName}
                withTableRole={false}
                header={header}
            >
                {body}
            </StickyViewGrid>
        );
    }

    return (
        <div className={tcls(style, 'relative mx-auto grid w-full min-w-0')}>
            <div className="w-full min-w-0 overflow-x-auto overflow-y-hidden overscroll-x-none border-tint-subtle">
                <div className={tcls('flex flex-col', tableContainerClassName)}>
                    {header}
                    {body}
                </div>
            </div>
        </div>
    );
}

function NativeViewGridHeader(
    props: TableGridViewProps & {
        stickyHeader: boolean;
        stickyFirstColumn: boolean;
        className?: string;
    }
) {
    const { block, view, headerCells, stickyHeader, stickyFirstColumn, className } = props;
    const firstVisibleColumn = view.columns[0];

    return (
        <div
            aria-hidden="true"
            className={tcls(
                'mb-1 rounded-lg border border-tint-subtle bg-tint',
                stickyHeader || !stickyFirstColumn ? 'overflow-hidden' : undefined,
                className
            )}
        >
            <table className="w-full table-fixed border-separate border-spacing-0">
                <NativeViewGridColumns {...props} />
                <thead>
                    <tr>
                        {headerCells.map(({ column, columns }) => {
                            const definition = block.data.definition[column];
                            if (!definition) {
                                return null;
                            }

                            const isStickyFirstColumn =
                                stickyFirstColumn && column === firstVisibleColumn;
                            return (
                                <th
                                    key={column}
                                    scope="col"
                                    colSpan={getHeaderColSpan(columns)}
                                    className={tcls(
                                        'relative px-3 py-2 font-medium text-sm text-tint-strong',
                                        isStickyFirstColumn
                                            ? stickyHeader
                                                ? 'z-20 bg-tint'
                                                : 'sticky left-0 z-20 bg-tint'
                                            : undefined,
                                        getColumnAlignment(definition)
                                    )}
                                    style={{
                                        left:
                                            stickyHeader && isStickyFirstColumn
                                                ? 'calc(-1 * var(--table-sticky-scroll-left, 0px))'
                                                : undefined,
                                    }}
                                    title={definition.title}
                                >
                                    {definition.title}
                                </th>
                            );
                        })}
                    </tr>
                </thead>
            </table>
        </div>
    );
}

function NativeViewGridBody(
    props: TableGridViewProps & {
        withHeader: boolean;
        stickyFirstColumn: boolean;
    }
) {
    const {
        block,
        view,
        records,
        withHeader,
        stickyFirstColumn,
        cellMergeLayout,
        headerCells,
        context,
    } = props;
    const firstVisibleColumn = view.columns[0];
    const lastVisibleColumn = view.columns.at(-1);
    const recordsById = new Map(records.map((record) => [record[0], record] as const));
    const recordIndexes = new Map(records.map((record, index) => [record[0], index] as const));

    return (
        <TableHoverTable
            className={tcls(
                'w-full table-fixed border-separate border-spacing-0',
                // Keep authored cell colors visible while the row is hovered.
                '[&>tbody>tr>td[data-table-hovered]:not([data-cell-background])]:bg-tint-hover',
                '[&>tbody>tr+tr>td]:border-t',
                // Search hides rows rather than removing them, so only count groups with a visible row.
                '[&>tbody:has(>tr:not([hidden]))~tbody>tr:first-child>td]:border-t'
            )}
        >
            <NativeViewGridColumns {...props} />
            {withHeader ? (
                <thead className="sr-only">
                    <tr>
                        {headerCells.map(({ column, columns }) => {
                            const definition = block.data.definition[column];
                            return definition ? (
                                <th key={column} scope="col" colSpan={getHeaderColSpan(columns)}>
                                    {definition.title}
                                </th>
                            ) : null;
                        })}
                    </tr>
                </thead>
            ) : null}
            {cellMergeLayout.recordGroups.map((recordGroup) => (
                <tbody key={recordGroup[0]}>
                    {recordGroup.map((recordId) => {
                        const record = recordsById.get(recordId);
                        const recordIndex = recordIndexes.get(recordId);
                        if (!record || recordIndex === undefined) {
                            return null;
                        }

                        return (
                            <tr key={recordId} data-record-id={recordId}>
                                {view.columns.map((column) => {
                                    const cellMerge = getTableCellMerge(
                                        cellMergeLayout,
                                        recordId,
                                        column
                                    );
                                    if (cellMerge && !cellMerge.isAnchor) {
                                        return null;
                                    }

                                    const definition = block.data.definition[column];
                                    if (!definition) {
                                        return null;
                                    }

                                    const { horizontalAlignment, verticalAlignment } =
                                        getTableCellAlignment(definition, cellMerge?.merge);
                                    const renderedColumns = cellMerge?.merge.columns ?? [column];
                                    const isLastColumn =
                                        renderedColumns.at(-1) === lastVisibleColumn;
                                    const isStickyFirstColumn =
                                        stickyFirstColumn && column === firstVisibleColumn;
                                    const rowSpan =
                                        cellMerge && cellMerge.merge.rowSpan > 1
                                            ? cellMerge.merge.rowSpan
                                            : undefined;
                                    const colSpan =
                                        cellMerge && cellMerge.merge.colSpan > 1
                                            ? cellMerge.merge.colSpan
                                            : undefined;
                                    const backgroundClassName = getCellBackgroundClassName(
                                        record[1],
                                        column
                                    );
                                    return (
                                        <td
                                            key={column}
                                            rowSpan={rowSpan}
                                            colSpan={colSpan}
                                            aria-rowspan={rowSpan}
                                            aria-colspan={colSpan}
                                            {...getCommentCellProps(context, recordId, column)}
                                            data-table-row-start={recordIndex}
                                            data-cell-background={
                                                backgroundClassName ? '' : undefined
                                            }
                                            data-table-row-end={
                                                recordIndex + (cellMerge?.merge.rowSpan ?? 1) - 1
                                            }
                                            className={tcls(
                                                'relative px-3 py-2 text-sm transition-colors',
                                                !isLastColumn
                                                    ? 'border-tint-subtle border-r'
                                                    : undefined,
                                                getNativeCellVerticalAlignment(verticalAlignment),
                                                isStickyFirstColumn
                                                    ? 'sticky left-0 z-10 bg-tint-base'
                                                    : undefined,
                                                backgroundClassName
                                            )}
                                        >
                                            <RecordColumnValue
                                                {...props}
                                                context={
                                                    cellMerge
                                                        ? { ...context, wideInlineImages: true }
                                                        : context
                                                }
                                                record={record}
                                                column={column}
                                                verticalAlignment={verticalAlignment}
                                                horizontalAlignment={horizontalAlignment}
                                            />
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            ))}
        </TableHoverTable>
    );
}

function NativeViewGridColumns(props: TableGridViewProps) {
    const { view, context } = props;
    const { columnWidths, autoSizedColumns, fixedColumns } = getViewGridLayout({
        view,
        mode: context.mode,
    });

    return (
        <colgroup>
            {view.columns.map((column) => (
                <col
                    key={column}
                    style={{
                        width: getColumnWidth({
                            column,
                            columnWidths,
                            autoSizedColumns,
                            fixedColumns,
                        }),
                    }}
                />
            ))}
        </colgroup>
    );
}

function getNativeCellVerticalAlignment(verticalAlignment: VerticalAlignment) {
    switch (verticalAlignment) {
        case 'self-start':
            return 'align-top';
        case 'self-end':
            return 'align-bottom';
        case 'self-center':
            return 'align-middle';
    }
}
