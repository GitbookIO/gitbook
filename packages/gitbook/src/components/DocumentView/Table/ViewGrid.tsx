import { getMergedCellWidth } from './cellMerges';
import { getTableHeaderCells } from './headerSpans';
import { getColumnWidth, getViewGridLayout } from './layout';
import { RecordRow } from './RecordRow';
import type { TableGridViewProps } from './Table';
import { getColumnAlignment } from './utils';
import { tcls } from '@/lib/tailwind';

interface ViewGridHeaderProps extends TableGridViewProps {
    className?: string;
    tableClassName?: string;
}

interface ViewGridProps extends TableGridViewProps {
    tableClassName?: string;
}

export function ViewGridHeader(props: ViewGridHeaderProps) {
    const { block, view, context, className, tableClassName } = props;
    const { tableWidth, columnWidths, autoSizedColumns, fixedColumns } = getViewGridLayout({
        block,
        view,
        mode: context.mode,
    });
    const stickyFirstColumn = context.mode !== 'print' && view.stickyFirstColumn === true;
    const withStickyHeader = context.mode !== 'print' && view.stickyHeader === true;
    const firstVisibleColumn = view.columns[0];

    return (
        <div
            role="rowgroup"
            className={tcls(
                tableClassName ?? tableWidth,
                'mb-1 flex flex-col rounded-lg border border-tint-subtle bg-tint',
                withStickyHeader || !stickyFirstColumn ? 'overflow-hidden' : undefined,
                className
            )}
        >
            <div role="row" className={tcls('flex', 'w-full')}>
                {getTableHeaderCells(block, view).map(({ column, columns }) => {
                    const definition = block.data.definition[column];
                    if (!definition) {
                        return null;
                    }

                    // A spanning title would stay pinned over columns that scroll away.
                    const isStickyFirstColumn =
                        stickyFirstColumn && column === firstVisibleColumn && columns.length === 1;

                    return (
                        <div
                            key={column}
                            role="columnheader"
                            aria-colspan={columns.length > 1 ? columns.length : undefined}
                            className={tcls(
                                'relative px-3 py-2 font-medium text-sm text-tint-strong',
                                isStickyFirstColumn
                                    ? withStickyHeader
                                        ? 'z-20 bg-tint'
                                        : 'sticky left-0 z-20 bg-tint'
                                    : undefined,
                                getColumnAlignment(definition)
                            )}
                            style={{
                                width: getMergedCellWidth(
                                    columns.map((spannedColumn) =>
                                        getColumnWidth({
                                            column: spannedColumn,
                                            columnWidths,
                                            autoSizedColumns,
                                            fixedColumns,
                                        })
                                    )
                                ),
                                minWidth: getMergedCellWidth(
                                    columns.map((spannedColumn) => {
                                        const columnWidth = columnWidths?.[spannedColumn];
                                        return columnWidth ? `${columnWidth}px` : '100px';
                                    })
                                ),
                                left:
                                    withStickyHeader && isStickyFirstColumn
                                        ? 'calc(-1 * var(--table-sticky-scroll-left, 0px))'
                                        : undefined,
                            }}
                            title={definition.title}
                        >
                            {definition.title}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function ViewGrid(props: ViewGridProps) {
    const { block, view, records, context, tableClassName } = props;
    const { tableWidth, autoSizedColumns, fixedColumns } = getViewGridLayout({
        block,
        view,
        mode: context.mode,
    });

    const body = (
        <div
            role="rowgroup"
            className={tcls('flex', 'flex-col', tableClassName ?? tableWidth, '[&>*+*]:border-t')}
        >
            {records.map((record) => (
                <RecordRow
                    key={record[0]}
                    record={record}
                    autoSizedColumns={autoSizedColumns}
                    fixedColumns={fixedColumns}
                    {...props}
                />
            ))}
        </div>
    );

    return <div className={tcls('flex', 'flex-col', tableClassName ?? tableWidth)}>{body}</div>;
}
