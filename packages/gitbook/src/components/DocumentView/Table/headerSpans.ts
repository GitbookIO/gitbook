import type { DocumentBlockTable, DocumentTableViewGrid } from '@gitbook/api';

/**
 * Temporary compatibility type until the published `@gitbook/api` includes `headerSpans`.
 */
interface TableHeaderSpan {
    column: string;
    colSpan: number;
}

type TableViewGridWithHeaderSpans = DocumentTableViewGrid & {
    headerSpans?: unknown;
};

/** A header span shorter than two columns is not a span. */
const HEADER_SPAN_MINIMUM = 2;
/** Same upper bound as the API applies to every table span. */
const HEADER_SPAN_MAXIMUM = 50;

/** A cell of the header row: a column's own title, or a title spanning several columns. */
export interface TableHeaderCell {
    /** Column whose title the cell shows. */
    column: string;
    /** Visible columns under the cell, `column` first. */
    columns: readonly string[];
}

/**
 * Resolve the header row of a grid view: one cell per visible column, except that a valid header
 * span shows its anchor's title over all its columns and hides the titles of the columns it covers.
 *
 * Matches the editor: invalid spans are ignored and overlapping spans are all dropped, so malformed
 * metadata degrades to one header per column instead of hiding a title.
 */
export function getTableHeaderCells(
    block: DocumentBlockTable,
    view: DocumentTableViewGrid
): TableHeaderCell[] {
    const spans = resolveTableHeaderSpans(block, view);
    const cells: TableHeaderCell[] = [];

    for (let index = 0; index < view.columns.length;) {
        const column = view.columns[index];
        if (column === undefined) break;

        const columns = spans.get(column) ?? [column];
        cells.push({ column, columns });
        index += columns.length;
    }

    return cells;
}

/** Return the `colSpan` of a header cell, or `undefined` when it covers a single column. */
export function getHeaderColSpan(columns: readonly string[]): number | undefined {
    return columns.length > 1 ? columns.length : undefined;
}

/** Return the covered columns of each valid header span, keyed by its anchor column. */
function resolveTableHeaderSpans(
    block: DocumentBlockTable,
    view: DocumentTableViewGrid
): Map<string, readonly string[]> {
    const rawSpans = (view as TableViewGridWithHeaderSpans).headerSpans;
    if (!Array.isArray(rawSpans) || rawSpans.length === 0) {
        return new Map();
    }

    const columnIndexes = new Map(view.columns.map((column, index) => [column, index]));
    const candidates: (readonly string[])[] = [];

    for (const candidate of rawSpans as unknown[]) {
        if (!isTableHeaderSpan(candidate)) continue;

        const start = columnIndexes.get(candidate.column);
        if (start === undefined) continue;

        const columns = view.columns.slice(start, start + candidate.colSpan);
        // A column without a definition renders no header or body cell to span over.
        if (
            columns.length !== candidate.colSpan ||
            columns.some((column) => !block.data.definition[column])
        ) {
            continue;
        }

        candidates.push(columns);
    }

    const ownerCounts = new Map<string, number>();
    for (const columns of candidates) {
        for (const column of columns) {
            ownerCounts.set(column, (ownerCounts.get(column) ?? 0) + 1);
        }
    }

    const spans = new Map<string, readonly string[]>();
    for (const columns of candidates) {
        const [anchor] = columns;
        if (!anchor || columns.some((column) => ownerCounts.get(column) !== 1)) continue;
        spans.set(anchor, columns);
    }

    return spans;
}

function isTableHeaderSpan(candidate: unknown): candidate is TableHeaderSpan {
    if (!candidate || typeof candidate !== 'object') {
        return false;
    }

    const span = candidate as { column?: unknown; colSpan?: unknown };
    return (
        typeof span.column === 'string' &&
        typeof span.colSpan === 'number' &&
        Number.isInteger(span.colSpan) &&
        span.colSpan >= HEADER_SPAN_MINIMUM &&
        span.colSpan <= HEADER_SPAN_MAXIMUM
    );
}
