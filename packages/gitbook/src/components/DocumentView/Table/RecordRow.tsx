import { getCommentCellProps } from '../utils';
import { getMergedCellWidth, getTableCellAlignment, getTableCellMerge } from './cellMerges';
import { getColumnWidth, hasStickyFirstColumn } from './layout';
import { RecordColumnValue } from './RecordColumnValue';
import type { TableGridViewProps, TableRecordKV } from './Table';
import { TableSearchRecord } from './TableSearch';
import { getCellBackgroundClassName } from './utils';
import './styles.css';
import { tcls } from '@/lib/tailwind';

export function RecordRow(
    props: TableGridViewProps & {
        record: TableRecordKV;
        autoSizedColumns: string[];
        fixedColumns: string[];
    }
) {
    const { view, record, autoSizedColumns, fixedColumns, block, context, cellMergeLayout } = props;
    const stickyFirstColumn = hasStickyFirstColumn(props);
    const firstVisibleColumn = view.columns[0];

    return (
        <TableSearchRecord
            role="row"
            recordId={record[0]}
            visibleClassName="flex"
            className={tcls('group/row', 'table-grid-row')}
        >
            {view.columns.map((column) => {
                const cellMerge = getTableCellMerge(cellMergeLayout, record[0], column);
                if (cellMerge && !cellMerge.isAnchor) {
                    return null;
                }

                const renderedColumns = cellMerge?.merge.columns ?? [column];
                const columnWidth = getMergedCellWidth(
                    renderedColumns.map((mergedColumn) =>
                        getColumnWidth({
                            column: mergedColumn,
                            columnWidths: context.mode === 'print' ? undefined : view.columnWidths,
                            autoSizedColumns,
                            fixedColumns,
                        })
                    )
                );
                const isStickyFirstColumnCell = stickyFirstColumn && column === firstVisibleColumn;
                const definition = block.data.definition[column];
                const alignment = definition
                    ? getTableCellAlignment(definition, cellMerge?.merge)
                    : undefined;

                return (
                    <div
                        key={column}
                        role="cell"
                        {...getCommentCellProps(context, record[0], column)}
                        aria-colspan={cellMerge?.merge.colSpan}
                        className={tcls(
                            'table-grid-cell',
                            isStickyFirstColumnCell ? 'table-grid-cell-sticky' : undefined,
                            getCellBackgroundClassName(record[1], column)
                        )}
                        // The cell's width and min-width both come from this, so it is carried once
                        // rather than spelled out twice in every cell's style attribute.
                        style={
                            {
                                '--table-column-width': columnWidth || '100px',
                            } as React.CSSProperties
                        }
                    >
                        <RecordColumnValue
                            {...props}
                            context={cellMerge ? { ...context, wideInlineImages: true } : context}
                            column={column}
                            verticalAlignment={alignment?.verticalAlignment}
                            horizontalAlignment={alignment?.horizontalAlignment}
                        />
                    </div>
                );
            })}
        </TableSearchRecord>
    );
}
