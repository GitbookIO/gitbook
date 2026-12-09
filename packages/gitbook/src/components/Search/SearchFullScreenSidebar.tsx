'use client';

import React from 'react';

import type { IconName } from '@gitbook/icons';

import { SectionIcon } from '../SiteSections/SectionIcon';
import { ToCLinkItemActiveStyles, ToCLinkItemStyles } from '../TableOfContents/styles';
import type { SearchSectionItem } from './search-props';
import {
    type SearchScopeControlProps,
    getSearchSectionScope,
    useSearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { useSearchVariantFilter } from './useSearchVariantFilter';
import { tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * Filters beside the full-screen search's results: every section, with its groups laid open, then
 * the languages and variants of the section searched. Styled like the site's table of contents.
 */
export const SearchFullScreenSidebar = React.memo(function SearchFullScreenSidebar(props: {
    scope: SearchScopeControlProps;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const language = useLanguage();
    const selection = useSearchScopeSelection(scope);
    const setSearchScope = useSetSearchScope();
    const variantFilter = useSearchVariantFilter(scope, selection);
    const currentSectionId = scope.section?.id;

    return (
        <div className={tcls('flex flex-col gap-6', className)}>
            {scope.withSections ? (
                <SidebarGroup label={tString(language, 'search_filter_sections')}>
                    <SidebarItem
                        label={tString(language, 'search_scope_section_all')}
                        active={selection.searchesAllSections}
                        onClick={() => setSearchScope('default', null)}
                    />
                    <SidebarSections
                        items={scope.sections}
                        selectedSectionId={selection.selectedSectionId}
                        onSelect={(item) =>
                            setSearchScope(...getSearchSectionScope(item, currentSectionId))
                        }
                    />
                </SidebarGroup>
            ) : null}
            {variantFilter && variantFilter.languages.length > 0 ? (
                <SidebarGroup label={tString(language, 'search_filter_languages')}>
                    {variantFilter.languages.map(({ lang, label }) => (
                        <SidebarItem
                            key={lang}
                            label={label}
                            active={lang === variantFilter.language}
                            onClick={() => variantFilter.pickLanguage(lang)}
                        />
                    ))}
                </SidebarGroup>
            ) : null}
            {variantFilter && variantFilter.variantsInLanguage.length > 0 ? (
                <SidebarGroup label={tString(language, 'search_filter_variants')}>
                    <SidebarItem
                        label={tString(language, 'search_scope_variant_all')}
                        active={variantFilter.variantId === null}
                        onClick={variantFilter.pickAllVariants}
                    />
                    {variantFilter.variantsInLanguage.map((variant) => (
                        <SidebarItem
                            key={variant.id}
                            label={variant.title}
                            active={variant.id === variantFilter.variantId}
                            onClick={() => variantFilter.pickVariant(variant.id)}
                        />
                    ))}
                </SidebarGroup>
            ) : null}
        </div>
    );
});

/** Sections in order; a group searches all of its sections, listed under it. */
function SidebarSections(props: {
    items: SearchSectionItem[];
    selectedSectionId: string | undefined;
    onSelect: (item: SearchSectionItem) => void;
}) {
    const { items, selectedSectionId, onSelect } = props;

    return items.map((item) => (
        <React.Fragment key={item.id}>
            <SidebarItem
                label={item.title}
                icon={item.icon}
                active={item.id === selectedSectionId}
                onClick={() => onSelect(item)}
            />
            {item.object === 'site-section-group' && item.children.length > 0 ? (
                <div className="ml-4.5 flex flex-col gap-y-0.5 border-l border-tint-subtle pl-1.5">
                    <SidebarSections
                        items={item.children}
                        selectedSectionId={selectedSectionId}
                        onSelect={onSelect}
                    />
                </div>
            ) : null}
        </React.Fragment>
    ));
}

function SidebarGroup(props: React.PropsWithChildren<{ label: string }>) {
    const { label, children } = props;
    const labelId = React.useId();

    return (
        <div role="group" aria-labelledby={labelId} className="flex flex-col gap-y-0.5">
            <div
                id={labelId}
                className="px-3 pb-1 font-heading text-xs font-semibold uppercase tracking-wide text-tint-subtle"
            >
                {label}
            </div>
            {children}
        </div>
    );
}

function SidebarItem(props: {
    label: string;
    icon?: string;
    active: boolean;
    onClick: () => void;
}) {
    const { label, icon, active, onClick } = props;

    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={onClick}
            className={tcls(
                ToCLinkItemStyles,
                'w-full text-left',
                active ? ToCLinkItemActiveStyles : null
            )}
        >
            {icon ? <SectionIcon icon={icon as IconName} /> : null}
            <span className="min-w-0 flex-1 truncate">{label}</span>
        </button>
    );
}
