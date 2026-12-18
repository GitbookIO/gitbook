import { getCommentCellProps } from '../utils';
import { getRecordRowCells } from './layout';
import { RecordColumnValue } from './RecordColumnValue';
import type { TableGridViewProps, TableRecordKV } from './Table';
import './styles.css';

export const RECORD_ROW_CLASSNAME = 'group/row table-grid-row';

export function RecordRow(
    props: TableGridViewProps & {
        record: TableRecordKV;
        isFirstRow: boolean;
        columnWidths: Record<string, number> | undefined;
        autoSizedColumns: string[];
        fixedColumns: string[];
        /** Width the row group already sets for auto-sized cells. */
        autoColumnWidth: string;
    }
) {
    const { record, isFirstRow, context } = props;
    let rowClassName = RECORD_ROW_CLASSNAME;
    if (isFirstRow) {
        rowClassName = `${RECORD_ROW_CLASSNAME} border-t-0`;
    }

    return (
        <div role="row" data-record-id={record[0]} className={rowClassName}>
            {getRecordRowCells(props).map((cell) => {
                let cellContext = context;
                if (cell.isMerged) {
                    cellContext = { ...context, wideInlineImages: true };
                }
                const cellProps: React.HTMLAttributes<HTMLDivElement> = {};
                if (cell.colSpan) {
                    cellProps['aria-colspan'] = cell.colSpan;
                }
                if (cell.width) {
                    cellProps.style = {
                        '--table-column-width': cell.width,
                    } as React.CSSProperties;
                }

                return (
                    <div
                        key={cell.column}
                        role="cell"
                        {...getCommentCellProps(context, record[0], cell.column)}
                        {...cellProps}
                        className={cell.className}
                    >
                        <RecordColumnValue
                            {...props}
                            context={cellContext}
                            column={cell.column}
                            verticalAlignment={cell.alignment?.verticalAlignment}
                            horizontalAlignment={cell.alignment?.horizontalAlignment}
                        />
                    </div>
                );
            })}
        </div>
    );
}

/**
 * A batch of consecutive rows whose HTML was rendered up front, see `getStaticRecordCellsHtml`.
 */
export function StaticRecordRows(props: { html: string }) {
    return (
        <div
            role="none"
            className="contents"
            // oxlint-disable-next-line react/no-danger -- Built by `getStaticRecordCellsHtml` with escaped text and attributes.
            dangerouslySetInnerHTML={{ __html: props.html }}
        />
    );
}
