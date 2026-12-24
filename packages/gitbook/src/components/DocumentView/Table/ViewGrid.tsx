import type { ContentRefURL } from '@gitbook/api';
import { getIconStyle } from '@gitbook/icons/getIconStyle';
import { getInlineIconSourceKey } from '@gitbook/icons/IconSources';

import { getMergedCellWidth } from './cellMerges';
import { getHeaderColSpan } from './headerSpans';
import {
    getAutoColumnWidth,
    getColumnWidth,
    getRecordRowCells,
    getViewGridLayout,
    hasStickyFirstColumn,
} from './layout';
import { RECORD_ROW_CLASSNAME, RecordRow, StaticRecordRows } from './RecordRow';
import { type StaticTableLinks, getStaticRecordCellsHtml } from './staticRowHtml';
import type { TableGridViewProps } from './Table';
import { getColumnAlignment } from './utils';
import { escapeHTML } from '@/lib/html';
import {
    getCustomizationIconStyle,
    getIconAssetURL,
    getInlineIconSources,
} from '@/lib/icons/inline';
import { resolveContentRefInDocument } from '@/lib/references';
import { tcls } from '@/lib/tailwind';

interface ViewGridHeaderProps extends TableGridViewProps {
    className?: string;
    tableClassName?: string;
}

interface ViewGridProps extends TableGridViewProps {
    tableClassName?: string;
}

export function ViewGridHeader(props: ViewGridHeaderProps) {
    const { block, view, headerCells, context, className, tableClassName } = props;
    const { tableWidth, columnWidths, autoSizedColumns, fixedColumns } = getViewGridLayout({
        view,
        mode: context.mode,
    });
    const stickyFirstColumn = hasStickyFirstColumn(props);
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
                {headerCells.map(({ column, columns }) => {
                    const definition = block.data.definition[column];
                    if (!definition) {
                        return null;
                    }

                    const isStickyFirstColumn = stickyFirstColumn && column === firstVisibleColumn;

                    return (
                        <div
                            key={column}
                            role="columnheader"
                            aria-colspan={getHeaderColSpan(columns)}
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

/** Group consecutive static rows so Flight carries tens of small HTML strings rather than thousands of row elements. */
const STATIC_ROW_CHUNK_SIZE = 40;

export async function ViewGrid(props: ViewGridProps) {
    const { block, view, records, context, tableClassName } = props;
    const { tableWidth, columnWidths, autoSizedColumns, fixedColumns } = getViewGridLayout({
        view,
        mode: context.mode,
    });
    const autoColumnWidth = getAutoColumnWidth({ columnWidths, autoSizedColumns, fixedColumns });
    const links = await getStaticTableLinks(props);

    const rowGroupStyle: Record<string, string> = {
        '--table-column-width': autoColumnWidth,
    };
    const iconSymbols: { id: string; viewBox: string; markup: string }[] = [];
    if (links) {
        if ('symbolId' in links.icons.external) {
            iconSymbols.push({
                id: links.icons.external.symbolId,
                viewBox: links.icons.external.viewBox,
                markup: links.icons.external.markup,
            });
        } else {
            rowGroupStyle['--table-ext-icon'] = `url("${links.icons.external.url}")`;
        }
        if ('symbolId' in links.icons.mailto) {
            iconSymbols.push({
                id: links.icons.mailto.symbolId,
                viewBox: links.icons.mailto.viewBox,
                markup: links.icons.mailto.markup,
            });
        } else {
            rowGroupStyle['--table-mailto-icon'] = `url("${links.icons.mailto.url}")`;
        }
    }

    const rowNodes: React.ReactNode[] = [];
    const pendingStaticRows: string[] = [];
    let pendingStaticKey = '';

    const flushStaticRows = () => {
        if (pendingStaticRows.length === 0) {
            return;
        }
        rowNodes.push(
            <StaticRecordRows key={pendingStaticKey} html={pendingStaticRows.join('')} />
        );
        pendingStaticRows.length = 0;
        pendingStaticKey = '';
    };

    for (let index = 0; index < records.length; index++) {
        const record = records[index]!;
        const isFirstRow = index === 0;
        const rowProps = {
            ...props,
            record,
            isFirstRow,
            columnWidths,
            autoSizedColumns,
            fixedColumns,
            autoColumnWidth,
        };
        const html = getStaticRecordCellsHtml({
            block,
            record,
            cells: getRecordRowCells(rowProps),
            context,
            links,
        });
        if (html !== null) {
            if (pendingStaticRows.length === 0) {
                pendingStaticKey = `static-${record[0]}`;
            }
            let rowClassName = RECORD_ROW_CLASSNAME;
            if (isFirstRow) {
                rowClassName = `${RECORD_ROW_CLASSNAME} border-t-0`;
            }
            pendingStaticRows.push(
                `<div role="row" data-record-id="${escapeHTML(record[0])}" class="${rowClassName}">${html}</div>`
            );
            if (pendingStaticRows.length >= STATIC_ROW_CHUNK_SIZE) {
                flushStaticRows();
            }
            continue;
        }
        flushStaticRows();
        rowNodes.push(<RecordRow key={record[0]} {...rowProps} />);
    }
    flushStaticRows();

    const body = (
        <div
            role="rowgroup"
            className={tcls('flex', 'flex-col', tableClassName ?? tableWidth)}
            // Inherited by every auto-sized cell, so only cells of another width set their own.
            style={rowGroupStyle as React.CSSProperties}
        >
            {rowNodes}
        </div>
    );

    let symbolSprite: React.ReactNode = null;
    if (iconSymbols.length > 0) {
        symbolSprite = (
            <svg aria-hidden="true" className="hidden">
                {iconSymbols.map((symbol) => (
                    <symbol
                        key={symbol.id}
                        id={symbol.id}
                        viewBox={symbol.viewBox}
                        // oxlint-disable-next-line react/no-danger -- Sanitized SVG markup from `getInlineIconSources`.
                        dangerouslySetInnerHTML={{ __html: symbol.markup }}
                    />
                ))}
            </svg>
        );
    }

    return (
        <div className={tcls('flex', 'flex-col', tableClassName ?? tableWidth)}>
            {symbolSprite}
            {body}
        </div>
    );
}

/**
 * Resolve the URL links of a table once, so its static rows can render them.
 */
async function getStaticTableLinks(props: ViewGridProps): Promise<StaticTableLinks | null> {
    const { block, document, context } = props;
    const { contentContext } = context;
    if (
        !contentContext ||
        !('customization' in contentContext) ||
        !context.isPageBody ||
        context.withLinkPreviews ||
        context.withCommentAnchors
    ) {
        return null;
    }

    const refs = new Map<string, ContentRefURL>();
    for (const fragment of block.fragments ?? []) {
        for (const node of fragment.nodes) {
            if (node.type !== 'paragraph') {
                continue;
            }
            for (const inline of node.nodes) {
                if (inline.object === 'inline' && inline.type === 'link') {
                    const ref = inline.data.ref;
                    if (ref.kind === 'url') {
                        refs.set(ref.url, ref);
                    }
                }
            }
        }
    }
    if (refs.size === 0) {
        return null;
    }

    const iconStyle = getCustomizationIconStyle(contentContext.customization);
    const [externalStyle, externalName] = getIconStyle(iconStyle, 'arrow-up-right');
    const [mailtoStyle, mailtoName] = getIconStyle(iconStyle, 'envelope');
    const [resolved, iconSources] = await Promise.all([
        Promise.all(
            [...refs.values()].map(
                async (ref) =>
                    [
                        ref.url,
                        await resolveContentRefInDocument(document, ref, contentContext, {
                            resolveAnchorText: false,
                        }),
                    ] as const
            )
        ),
        getInlineIconSources(contentContext, [
            { icon: 'arrow-up-right', iconStyle },
            { icon: 'envelope', iconStyle },
        ]),
    ]);
    const external = iconSources[getInlineIconSourceKey(externalStyle, externalName)];
    const mailto = iconSources[getInlineIconSourceKey(mailtoStyle, mailtoName)];
    const symbolPrefix = `gb-table-icon-${block.key ?? 'default'}`;

    let externalIcon: StaticTableLinks['icons']['external'] = {
        url: getIconAssetURL(externalStyle, externalName),
    };
    if (external) {
        externalIcon = { ...external, symbolId: `${symbolPrefix}-ext` };
    }
    let mailtoIcon: StaticTableLinks['icons']['mailto'] = {
        url: getIconAssetURL(mailtoStyle, mailtoName),
    };
    if (mailto) {
        mailtoIcon = { ...mailto, symbolId: `${symbolPrefix}-mailto` };
    }

    let defaultTarget: StaticTableLinks['defaultTarget'];
    if (contentContext.customization.externalLinks.target === 'blank') {
        defaultTarget = '_blank';
    }
    return {
        resolved: new Map(resolved),
        defaultTarget,
        icons: {
            external: externalIcon,
            mailto: mailtoIcon,
        },
    };
}
