'use client';

import React from 'react';

import { SiteInsightsLinkPosition } from '@gitbook/api';
import { Icon } from '@gitbook/icons';

import type { TableCheckboxColumn, TableSelectColumn } from './search';
import {
    type SelectedOptions,
    type TableSearchRecordData,
    getVisibleTableRecordIds,
} from './searchMatch';
import {
    type SlugFilterEntry,
    getAppliedSlugFilter,
    reconcileSelectedOptions,
    resolveSlugFilter,
    slugFilterKey,
} from './slugFilter';
import { useTrackEvent } from '@/components/Insights';
import { Button, Checkbox, DropdownMenu, DropdownMenuItem, Input } from '@/components/primitives';
import { toNonEmbedLink } from '@/components/utils/link';
import { tString, useLanguage } from '@/intl/client';
import { selectStore } from '@/lib/select';
import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * Client-side table search.
 *
 * Site pages are statically rendered and can't read `searchParams`, so filtering happens entirely
 * on the client rather than round-tripping through the server. The provider matches every record
 * once and hides the rows/cards (`[data-record-id]`) that don't match, so they need no client
 * component of their own.
 */

type TableSearchContextValue = {
    query: string;
    setQuery: (query: string) => void;
    selectedOptions: SelectedOptions;
    toggleOption: (column: string, value: string) => void;
    /** Checkbox columns whose filter is currently enabled. */
    checkedColumns: ReadonlySet<string>;
    toggleCheckbox: (column: string) => void;
    /**
     * Ids of the records matching the active filters, or `null` when no filter is active
     * (in which case every record is shown).
     */
    visibleIds: ReadonlySet<string> | null;
    /** True when there are records but the active filters match none of them. */
    isEmpty: boolean;
    /**
     * Select columns the reader's content selection narrowed and the reader has left alone.
     * A column they have since filtered themselves drops out, since the table no longer shows it.
     */
    slugFilter: SlugFilterEntry[];
    /** Drop the selection driving {@link slugFilter}, site-wide. The only thing that clears one. */
    clearSlugFilter: () => void;
};

const TableSearchContext = React.createContext<TableSearchContextValue | null>(null);

/**
 * Holds the search query and active filters for a single table, and renders its container.
 */
export function TableSearchProvider(
    props: React.HTMLAttributes<HTMLDivElement> & {
        records?: TableSearchRecordData[];
        recordGroups?: readonly (readonly string[])[];
        /** Select columns of this table, so the reader's content selection can narrow them. */
        selectColumns?: TableSelectColumn[];
        children: React.ReactNode;
    }
) {
    const { records = [], recordGroups = [], selectColumns = [], children, ...rest } = props;
    const containerRef = React.useRef<HTMLDivElement>(null);
    const [query, setQuery] = React.useState('');
    const [selectedOptions, setSelectedOptions] = React.useState<SelectedOptions>(() => ({}));
    const [checkedColumns, setCheckedColumns] = React.useState<ReadonlySet<string>>(
        () => new Set()
    );

    // The selection that drives this lives outside the table — a tab, a select button or a picker
    // elsewhere on the page — so this synchronises with it rather than deriving from it.
    const slugFilter = useSlugFilter(selectColumns);

    // Columns the selection narrowed last time round. Kept so a new selection — or clearing it —
    // undoes the previous one, rather than leaving a filter the reader can no longer account for.
    const narrowedColumns = React.useRef<string[]>([]);

    const toggleOption = React.useCallback((column: string, value: string) => {
        // The reader is taking this column over, so the selection no longer owns it: a later clear
        // must leave their choice of options alone. Their change stays local — the filter is this
        // table's, for this visit, while the selection is site-wide and persists, so only the
        // clear beside the notice touches it.
        narrowedColumns.current = narrowedColumns.current.filter((narrowed) => narrowed !== column);

        setSelectedOptions((previous) => {
            const values = new Set(previous[column]);
            if (values.has(value)) {
                values.delete(value);
            } else {
                values.add(value);
            }

            const next = { ...previous };
            if (values.size === 0) {
                delete next[column];
            } else {
                next[column] = values;
            }
            return next;
        });
    }, []);

    const toggleCheckbox = React.useCallback((column: string) => {
        setCheckedColumns((previous) => {
            const next = new Set(previous);
            if (next.has(column)) {
                next.delete(column);
            } else {
                next.add(column);
            }
            return next;
        });
    }, []);

    React.useEffect(() => {
        const previouslyNarrowed = narrowedColumns.current;
        narrowedColumns.current = slugFilter.map((entry) => entry.column);

        setSelectedOptions((previous) =>
            reconcileSelectedOptions(previous, previouslyNarrowed, slugFilter)
        );
    }, [slugFilter]);

    // What the notice may speak for: the columns the selection narrowed and the reader has left
    // alone. A column they have since filtered themselves still has an active slug, but the table
    // is no longer showing it, so the notice must not claim it.
    const appliedSlugFilter = React.useMemo(
        () => getAppliedSlugFilter(slugFilter, selectedOptions),
        [slugFilter, selectedOptions]
    );

    // Clearing goes through the store rather than local state: the selection is what persists, so
    // only dropping it there stops the filter coming back on the next load. It is site-wide, so a
    // tab elsewhere on the page reverts to its default too. This is the only thing that clears a
    // selection — changing the filter never does.
    const clearSlugFilter = React.useCallback(() => {
        for (const entry of appliedSlugFilter) {
            selectStore.deactivate(entry.slug);
        }
    }, [appliedSlugFilter]);

    // Match every record once, here, rather than in each row — rows just look themselves up by id.
    const visibleIds = React.useMemo(
        () =>
            getVisibleTableRecordIds({
                records,
                recordGroups,
                query,
                selectedOptions,
                checkedColumns,
            }),
        [records, recordGroups, query, selectedOptions, checkedColumns]
    );

    React.useLayoutEffect(() => {
        if (!containerRef.current) {
            return;
        }
        for (const row of getRecordElements(containerRef.current)) {
            row.hidden = visibleIds !== null && !visibleIds.has(row.dataset.recordId ?? '');
        }
    }, [visibleIds]);

    useStaticLinkClicks(containerRef);

    const isEmpty = visibleIds !== null && records.length > 0 && visibleIds.size === 0;

    const value = React.useMemo(
        () => ({
            query,
            setQuery,
            selectedOptions,
            toggleOption,
            checkedColumns,
            toggleCheckbox,
            visibleIds,
            isEmpty,
            slugFilter: appliedSlugFilter,
            clearSlugFilter,
        }),
        [
            query,
            setQuery,
            selectedOptions,
            toggleOption,
            checkedColumns,
            toggleCheckbox,
            visibleIds,
            isEmpty,
            appliedSlugFilter,
            clearSlugFilter,
        ]
    );

    return (
        <TableSearchContext.Provider value={value}>
            <div ref={containerRef} data-table-search="" {...rest}>
                {children}
            </div>
        </TableSearchContext.Provider>
    );
}

/** The rows or cards of this table, leaving out those of a table nested in one of them. */
function getRecordElements(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>('[data-record-id]')).filter(
        (element) => element.closest('[data-table-search]') === container
    );
}

/**
 * Track clicks on the links of static rows, which `Link` would otherwise handle: they are all
 * external, see `getStaticRecordCellsHtml`.
 */
function useStaticLinkClicks(containerRef: React.RefObject<HTMLDivElement | null>) {
    const trackEvent = useTrackEvent();

    React.useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        const onClick = (event: MouseEvent) => {
            if (!(event.target instanceof Element)) {
                return;
            }
            const link = event.target.closest('a[data-table-link]');
            const href = link?.getAttribute('href');
            if (!link || !href || link.closest('[data-table-search]') !== container) {
                return;
            }

            trackEvent(
                {
                    type: 'link_click',
                    link: {
                        target: { kind: 'url', url: href },
                        position: SiteInsightsLinkPosition.Content,
                    },
                },
                undefined,
                { immediate: true }
            );

            // Embedded in an iframe, other URLs can only open in a new window.
            if (window.self !== window.top) {
                event.preventDefault();
                window.open(toNonEmbedLink(href), '_blank', 'noopener noreferrer');
            }
        };

        container.addEventListener('click', onClick);
        return () => container.removeEventListener('click', onClick);
    }, [containerRef, trackEvent]);
}

/**
 * The reader's selection, reduced to the columns of *this* table.
 *
 * Subscribes once and returns a string rather than an object: `useSyncExternalStore` compares
 * snapshots by identity, so a fresh object each call would loop. It also means a selection that
 * changes nothing for this table re-renders nothing — the reason `useSelect` stopped exposing the
 * recency list in the first place.
 */
function useSlugFilter(selectColumns: TableSelectColumn[]): SlugFilterEntry[] {
    const columnsKey = selectColumns
        .map(
            (column) =>
                `${column.id}:${column.options.map((option) => `${option.value}=${option.label}`).join('|')}`
        )
        .join(';');

    const getKey = React.useCallback(
        () => slugFilterKey(resolveSlugFilter(selectColumns, selectStore.getState().slugs)),
        // `selectColumns` is a fresh array each render; its contents are what matter.
        // oxlint-disable-next-line react-hooks/exhaustive-deps
        [columnsKey]
    );

    const filterKey = React.useSyncExternalStore(selectStore.subscribe, getKey, getKey);

    // The key is only an identity: rebuild the filter itself when it moves, rather than parsing the
    // key back apart, since an option value can be any string an import gave it.
    return React.useMemo(
        () => resolveSlugFilter(selectColumns, selectStore.getState().slugs),
        // oxlint-disable-next-line react-hooks/exhaustive-deps
        [filterKey]
    );
}

function useTableSearch(): TableSearchContextValue {
    const context = React.useContext(TableSearchContext);
    if (!context) {
        throw new Error('useTableSearch must be used within a <TableSearchProvider>');
    }
    return context;
}

/**
 * The search form rendered above a table, with a multi-select filter dropdown per select column.
 */
export function TableSearchInput(props: {
    selectColumns?: TableSelectColumn[];
    checkboxColumns?: TableCheckboxColumn[];
    className?: ClassValue;
}) {
    const { selectColumns = [], checkboxColumns = [] } = props;
    const language = useLanguage();
    const { query, setQuery } = useTableSearch();
    const hasFilters = selectColumns.length > 0 || checkboxColumns.length > 0;

    return (
        <Input
            label={tString(language, 'search')}
            value={query}
            onValueChange={setQuery}
            leading="magnifying-glass"
            clearButton
            sizing="small"
            keyboardShortcut={false}
            className={tcls('w-full', props.className)}
            trailing={
                hasFilters ? (
                    // Stop clicks from bubbling to the input container, which would refocus the input.
                    <div
                        className="flex items-center gap-1"
                        onClick={(event) => event.stopPropagation()}
                    >
                        {selectColumns.map((column) => (
                            <SelectFilterDropdown key={column.id} column={column} />
                        ))}
                        {checkboxColumns.map((column) => (
                            <CheckboxFilter key={column.id} column={column} />
                        ))}
                    </div>
                ) : undefined
            }
        />
    );
}

/**
 * Shown below the table when the active filters match no records.
 */
export function TableSearchEmpty(props: { className?: ClassValue }) {
    const language = useLanguage();
    const { query, isEmpty } = useTableSearch();

    if (!isEmpty) {
        return null;
    }

    const trimmed = query.trim();
    return (
        <div className={tcls('mx-auto py-8 text-center text-sm text-tint', props.className)}>
            {trimmed
                ? tString(language, 'search_no_results_for', trimmed)
                : tString(language, 'search_no_results')}
        </div>
    );
}

/**
 * Names the selection narrowing this table, and lets the reader drop it.
 *
 * Deliberately worded around the *selection* rather than the filter: the column dropdown beside it
 * shows the same column as active, but clearing there only resets local state and the filter returns
 * on the next load. This is the control that actually undoes it.
 *
 * Rendered independently of the search bar. `shouldShowTableSearch` leaves the filter controls off
 * cards, off grids below the row threshold, and off any table whose author turned search off — and
 * in every one of those a narrowed table would otherwise just read as missing rows.
 */
export function TableSelectionFilter(props: { className?: ClassValue }) {
    const language = useLanguage();
    const { slugFilter, clearSlugFilter } = useTableSearch();

    if (slugFilter.length === 0) {
        return null;
    }

    return (
        <div
            className={tcls('flex flex-wrap items-center gap-2 text-sm text-tint', props.className)}
        >
            <Icon icon="filter" className="size-3 shrink-0" />
            <span>
                {tString(
                    language,
                    'table_filtered_by_selection',
                    slugFilter.map((entry) => entry.label).join(', ')
                )}
            </span>
            <Button
                variant="blank"
                size="xsmall"
                icon="xmark"
                iconOnly
                label={tString(language, 'table_clear_selection')}
                onClick={clearSlugFilter}
            />
        </div>
    );
}

/**
 * A blank multi-select dropdown button for a single select column. Becomes `active` while any
 * of its options are selected.
 */
function SelectFilterDropdown(props: { column: TableSelectColumn }) {
    const { column } = props;
    const language = useLanguage();
    const { selectedOptions, toggleOption } = useTableSearch();
    const selectedValues = selectedOptions[column.id];
    const activeCount = selectedValues?.size ?? 0;
    // Fall back to a generic "Filter" label when the column title is hidden/empty.
    const label = column.label.trim() || tString(language, 'search_scope_title');

    return (
        <DropdownMenu
            align="end"
            button={
                <Button
                    variant="blank"
                    size="xsmall"
                    active={activeCount > 0}
                    label={activeCount > 1 ? `${label} · ${activeCount}` : label}
                    trailing={<Icon icon="chevron-down" className="size-3" />}
                />
            }
        >
            {column.options.map((option) => {
                const selected = selectedValues?.has(option.value) ?? false;
                return (
                    <DropdownMenuItem
                        key={option.value}
                        active={selected}
                        leadingIcon={selected ? 'check' : undefined}
                        // `closeOnClick={false}` keeps the menu open so several options can be
                        // toggled at once.
                        closeOnClick={false}
                        onClick={() => toggleOption(column.id, option.value)}
                    >
                        {option.label || option.value}
                    </DropdownMenuItem>
                );
            })}
        </DropdownMenu>
    );
}

/**
 * A checkbox control filtering the table to records where the given checkbox column is checked.
 */
function CheckboxFilter(props: { column: TableCheckboxColumn }) {
    const { column } = props;
    const language = useLanguage();
    const { checkedColumns, toggleCheckbox } = useTableSearch();
    const checked = checkedColumns.has(column.id);
    const id = `table-search-checkbox-${column.id}`;
    // Fall back to a generic "Filter" label when the column title is hidden/empty.
    const label = column.label.trim() || tString(language, 'search_scope_title');

    return (
        <label
            htmlFor={id}
            className="flex cursor-pointer select-none items-center gap-1.5 px-2 text-sm text-tint"
        >
            <Checkbox
                id={id}
                size="small"
                checked={checked}
                onCheckedChange={() => toggleCheckbox(column.id)}
            />
            {label}
        </label>
    );
}
