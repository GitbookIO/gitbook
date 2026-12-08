'use client';

import React from 'react';

import { Icon } from '@gitbook/icons';

import { useRecentSearchQueries } from './recent-queries';
import type { SearchSectionItem } from './search-props';
import {
    type SearchScopeControlProps,
    getSearchSectionScope,
    useSearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { t, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

const FILTER_ROW_CLASSNAME: ClassValue = [
    'flex items-center gap-2.5 px-2 py-1.5 text-sm text-tint',
    'rounded-corners:rounded-md circular-corners:rounded-xl',
    'transition-colors hover:bg-tint-hover hover:text-tint-strong',
];

/**
 * Sidebar of the full-screen search: the sections and variants searched, as the scope control
 * offers them, and the recent searches.
 */
export function SearchFullScreenFilters(props: {
    /** Without sections or variants to pick, only the recent searches are shown. */
    scope: SearchScopeControlProps | null;
    siteSpaceId: string;
    query: string;
    onSearch: (query: string) => void;
}) {
    const { scope, siteSpaceId, query, onSearch } = props;
    const language = useLanguage();
    const recentQueries = useRecentSearchQueries(siteSpaceId);
    // Before a query is typed, the search lists them itself.
    const shownRecentQueries = query ? recentQueries.filter((entry) => entry.query !== query) : [];

    return (
        <div className="flex flex-col gap-6">
            {scope ? <ScopeFilters scope={scope} /> : null}
            {shownRecentQueries.length > 0 ? (
                <FilterGroup label={t(language, 'search_recent_queries')}>
                    <ul className="flex flex-col gap-0.5">
                        {shownRecentQueries.map((entry) => (
                            <li key={entry.query}>
                                <button
                                    type="button"
                                    onClick={() => onSearch(entry.query)}
                                    className={tcls(FILTER_ROW_CLASSNAME, 'w-full text-left')}
                                >
                                    <Icon
                                        icon="clock"
                                        className="size-3.5 shrink-0 text-tint-subtle"
                                    />
                                    <span className="min-w-0 truncate">{entry.query}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </FilterGroup>
            ) : null}
        </div>
    );
}

function ScopeFilters(props: { scope: SearchScopeControlProps }) {
    const { scope } = props;
    const language = useLanguage();
    const selection = useSearchScopeSelection(scope);
    const setSearchScope = useSetSearchScope();
    const name = React.useId();
    const selectedSectionId = selection.searchesAllSections
        ? undefined
        : selection.selectedSection?.id;

    return (
        <>
            {scope.withSections ? (
                <FilterGroup label={t(language, 'search_filter_sections')} radio>
                    <FilterOption
                        name={`${name}-section`}
                        checked={selection.searchesAllSections}
                        onSelect={() => setSearchScope('default', null)}
                    >
                        {t(language, 'search_scope_section_all')}
                    </FilterOption>
                    {scope.sections.map((item) => (
                        <SectionFilterOptions
                            key={item.id}
                            item={item}
                            depth={0}
                            name={`${name}-section`}
                            currentSectionId={scope.section?.id}
                            selectedSectionId={selectedSectionId}
                        />
                    ))}
                </FilterGroup>
            ) : null}
            {selection.withVariantControl ? (
                <FilterGroup label={t(language, 'search_filter_variants')} radio>
                    <FilterOption
                        name={`${name}-variant`}
                        checked={!selection.variantScopeIsExtended}
                        onSelect={() => setSearchScope(selection.currentVariantScope)}
                    >
                        {t(language, 'search_scope_variant_current', scope.spaceTitle)}
                    </FilterOption>
                    <FilterOption
                        name={`${name}-variant`}
                        checked={selection.variantScopeIsExtended}
                        onSelect={() => setSearchScope('extended')}
                    >
                        {t(language, 'search_scope_variant_all')}
                    </FilterOption>
                </FilterGroup>
            ) : null}
        </>
    );
}

/**
 * A section, or a section group followed by its sections: picking the group searches all of them.
 */
function SectionFilterOptions(props: {
    item: SearchSectionItem;
    depth: number;
    name: string;
    currentSectionId: string | undefined;
    selectedSectionId: string | undefined;
}) {
    const { item, depth, name, currentSectionId, selectedSectionId } = props;
    const setSearchScope = useSetSearchScope();

    return (
        <>
            <FilterOption
                name={name}
                depth={depth}
                checked={item.id === selectedSectionId}
                onSelect={() => setSearchScope(...getSearchSectionScope(item, currentSectionId))}
            >
                {item.title}
            </FilterOption>
            {item.object === 'site-section-group'
                ? item.children.map((child) => (
                      <SectionFilterOptions
                          key={child.id}
                          {...props}
                          item={child}
                          depth={depth + 1}
                      />
                  ))
                : null}
        </>
    );
}

function FilterGroup(props: {
    label: React.ReactNode;
    radio?: boolean;
    children: React.ReactNode;
}) {
    const { label, radio = false, children } = props;
    const labelId = React.useId();

    return (
        <div
            role={radio ? 'radiogroup' : 'group'}
            aria-labelledby={labelId}
            className="animate-blur-in flex flex-col gap-0.5"
        >
            <p
                id={labelId}
                className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-tint-subtle"
            >
                {label}
            </p>
            {children}
        </div>
    );
}

function FilterOption(props: {
    name: string;
    checked: boolean;
    onSelect: () => void;
    depth?: number;
    children: React.ReactNode;
}) {
    const { name, checked, onSelect, depth = 0, children } = props;

    return (
        <label
            className={tcls(
                FILTER_ROW_CLASSNAME,
                'cursor-pointer has-checked:text-tint-strong has-focus-visible:ring-2 has-focus-visible:ring-primary-hover'
            )}
            style={depth > 0 ? { paddingLeft: `${0.5 + depth * 1.25}rem` } : undefined}
        >
            <input
                type="radio"
                name={name}
                checked={checked}
                onChange={onSelect}
                className="size-3.5 shrink-0 accent-[rgb(var(--primary-9))] focus-visible:outline-none"
            />
            <span className="min-w-0 truncate">{children}</span>
        </label>
    );
}
