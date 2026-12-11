'use client';

import React from 'react';

import type { IconName } from '@gitbook/icons';

import { Button, Checkbox, Popover, Tooltip } from '../primitives';
import { SectionIcon } from '../SiteSections/SectionIcon';
import { ToCLinkItemStyles } from '../TableOfContents/styles';
import {
    NO_SEARCH_FILTERS,
    type SearchFilters,
    flattenSearchSections,
    getSearchFilterAvailability,
    getSearchFilterSections,
    getSearchLanguages,
    getSearchVersionOptions,
    hasSearchFilters,
    isSearchSectionItemChecked,
    isSearchVersionChecked,
    toggleSearchLanguage,
    toggleSearchSection,
    toggleSearchVersion,
} from './search-filters';
import type { SearchSectionItem, SearchVariant } from './search-props';
import { useSearchFilters, useSetSearchFilters } from './useSearchFilters';
import { tString, useLanguage } from '@/intl/client';
import { languages as translations } from '@/intl/translations';
import { type ClassValue, tcls } from '@/lib/tailwind';

/** What the full-screen search's filters are built from. */
export interface SearchFiltersScope {
    siteSpaceId: string;
    /** Variants of the section being read. */
    variants: SearchVariant[];
    sections: SearchSectionItem[];
    withSections: boolean;
}

type SearchFilterAvailability = ReturnType<typeof getSearchFilterAvailability>;

/** Values that would search nothing are disabled, not hidden, so the list never changes shape. */
export const SearchFullScreenSidebar = React.memo(function SearchFullScreenSidebar(props: {
    scope: SearchFiltersScope;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const language = useLanguage();
    const filters = useSearchFilters();
    const setFilters = useSetSearchFilters();

    const sections = getSearchFilterSections({
        sections: scope.sections,
        siteSpaceId: scope.siteSpaceId,
        variants: scope.variants,
    });
    const availability = getSearchFilterAvailability({ filters, sections });
    const siteLanguages = getSearchLanguages({
        sections: scope.sections,
        variants: scope.variants,
    });
    // Without sections to nest them under, the versions of the one being read stand on their own.
    const versions = scope.withSections
        ? []
        : flattenSearchSections(sections).flatMap((section) =>
              getSearchVersionOptions(section.variants ?? [])
          );
    const notInLanguages = tString(language, 'search_filter_unavailable_in_languages');

    return (
        <div className={tcls('flex flex-col gap-6', className)}>
            {scope.withSections ? (
                <FilterGroup label={tString(language, 'search_filter_sections')}>
                    <SectionFilters
                        items={scope.sections}
                        filters={filters}
                        availability={availability}
                        unavailableReason={notInLanguages}
                        onChange={setFilters}
                    />
                </FilterGroup>
            ) : null}
            {versions.length > 0 ? (
                <FilterGroup label={tString(language, 'search_filter_variants')}>
                    {versions.map((option) => (
                        <FilterCheckbox
                            key={option.title}
                            label={option.title}
                            checked={isSearchVersionChecked({ option, filters })}
                            unavailableReason={
                                availability.version(option) ? undefined : notInLanguages
                            }
                            onCheckedChange={(checked) =>
                                setFilters(toggleSearchVersion({ filters, option, checked }))
                            }
                        />
                    ))}
                </FilterGroup>
            ) : null}
            {siteLanguages.length > 0 ? (
                <FilterGroup label={tString(language, 'search_filter_languages')}>
                    {siteLanguages.map(({ lang, title }) => (
                        <FilterCheckbox
                            key={lang}
                            label={
                                title ??
                                translations[lang as keyof typeof translations]?.language ??
                                lang
                            }
                            checked={filters.langs.includes(lang)}
                            unavailableReason={
                                availability.language(lang)
                                    ? undefined
                                    : tString(language, 'search_filter_unavailable_in_sections')
                            }
                            onCheckedChange={(checked) =>
                                setFilters(toggleSearchLanguage({ filters, lang, checked }))
                            }
                        />
                    ))}
                </FilterGroup>
            ) : null}
            <Button
                variant="blank"
                size="small"
                label={tString(language, 'clear')}
                // Hidden rather than removed, so checking the first filter moves nothing.
                className={tcls('self-start', hasSearchFilters(filters) ? null : 'invisible')}
                onClick={() => setFilters(NO_SEARCH_FILTERS)}
            />
        </div>
    );
});

/** The filters on screens too narrow to show them beside the results, behind a button. */
export function SearchFiltersButton(props: { scope: SearchFiltersScope; className?: ClassValue }) {
    const { scope, className } = props;
    const language = useLanguage();
    const filters = useSearchFilters();
    const [open, setOpen] = React.useState(false);
    const buttonRef = React.useRef<HTMLButtonElement | HTMLAnchorElement>(null);

    return (
        <div className={tcls('relative shrink-0', className)}>
            <Button
                ref={buttonRef}
                variant="blank"
                size="medium"
                iconOnly
                icon="filter"
                label={tString(language, 'search_filters')}
                active={open}
                aria-expanded={open}
                onClick={() => setOpen((current) => !current)}
            />
            {hasSearchFilters(filters) ? (
                <span
                    aria-hidden
                    className="pointer-events-none absolute right-1.5 top-1.5 size-2 rounded-full bg-primary-solid"
                />
            ) : null}
            <Popover
                anchor={buttonRef}
                content={<SearchFullScreenSidebar scope={scope} />}
                rootProps={{
                    open,
                    onOpenChange: (nextOpen, eventDetails) => {
                        // Without a trigger, the button counts as outside: its own click toggles.
                        if (
                            eventDetails.reason === 'outside-press' &&
                            buttonRef.current?.contains(eventDetails.event.target as Node)
                        ) {
                            eventDetails.cancel();
                            return;
                        }
                        setOpen(nextOpen);
                    },
                }}
                positionerProps={{ align: 'end' }}
                popupProps={{ className: 'w-72 p-2' }}
            />
        </div>
    );
}

/** Sections in order, with the versions of each and the sections of each group under them. */
function SectionFilters(props: {
    items: SearchSectionItem[];
    filters: SearchFilters;
    availability: SearchFilterAvailability;
    unavailableReason: string;
    onChange: (filters: SearchFilters) => void;
}) {
    const { items, filters, availability, unavailableReason, onChange } = props;

    return items.map((item) => {
        const checked = isSearchSectionItemChecked({ item, filters });
        const versions =
            item.object === 'site-section' ? getSearchVersionOptions(item.variants ?? []) : [];

        return (
            <React.Fragment key={item.id}>
                <FilterCheckbox
                    label={item.title}
                    icon={item.icon}
                    checked={checked === true}
                    indeterminate={checked === 'mixed'}
                    unavailableReason={availability.section(item) ? undefined : unavailableReason}
                    onCheckedChange={(next) =>
                        onChange(toggleSearchSection({ filters, item, checked: next }))
                    }
                />
                {item.object === 'site-section-group' || versions.length > 0 ? (
                    <div className="ml-5 flex flex-col gap-y-0.5 border-l border-tint-subtle pl-1.5">
                        {item.object === 'site-section-group' ? (
                            <SectionFilters {...props} items={item.children} />
                        ) : (
                            versions.map((option) => (
                                <FilterCheckbox
                                    key={option.title}
                                    label={option.title}
                                    checked={isSearchVersionChecked({ option, filters })}
                                    unavailableReason={
                                        availability.version(option) ? undefined : unavailableReason
                                    }
                                    onCheckedChange={(next) =>
                                        onChange(
                                            toggleSearchVersion({ filters, option, checked: next })
                                        )
                                    }
                                />
                            ))
                        )}
                    </div>
                ) : null}
            </React.Fragment>
        );
    });
}

function FilterGroup(props: React.PropsWithChildren<{ label: string }>) {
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

function FilterCheckbox(props: {
    label: string;
    icon?: string;
    checked: boolean;
    indeterminate?: boolean;
    /** Why it can't be checked, shown on hover; it is enabled without one. */
    unavailableReason?: string;
    onCheckedChange: (checked: boolean) => void;
}) {
    const {
        label,
        icon,
        checked,
        indeterminate = false,
        unavailableReason,
        onCheckedChange,
    } = props;
    const disabled = Boolean(unavailableReason);

    return (
        <Tooltip label={unavailableReason} disabled={!disabled} side="right">
            <label
                className={tcls(
                    ToCLinkItemStyles,
                    'w-full gap-2',
                    disabled ? 'cursor-not-allowed opacity-7' : 'cursor-pointer'
                )}
            >
                <Checkbox
                    size="small"
                    checked={checked}
                    indeterminate={indeterminate}
                    disabled={disabled}
                    onCheckedChange={(next) => onCheckedChange(next)}
                />
                {icon ? <SectionIcon icon={icon as IconName} /> : null}
                <span className="min-w-0 flex-1 truncate">{label}</span>
            </label>
        </Tooltip>
    );
}
