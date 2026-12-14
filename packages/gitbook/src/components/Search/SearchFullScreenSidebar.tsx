'use client';

import React from 'react';

import { Icon, type IconName } from '@gitbook/icons';

import { useIsMobile } from '../hooks/useIsMobile';
import { Button, Popover, Tooltip } from '../primitives';
import { SectionIcon } from '../SiteSections/SectionIcon';
import {
    NO_SEARCH_FILTERS,
    type SearchFilters,
    type SearchVersionOption,
    flattenSearchSections,
    getSearchFilterAvailability,
    getSearchLanguages,
    getSearchVersionOptions,
    hasSearchFilters,
    normalizeSearchFilters,
    isSearchSectionItemChecked,
    isSearchVersionChecked,
    toggleSearchLanguage,
    toggleSearchSection,
    toggleSearchVersion,
} from './search-filters';
import type { SearchSectionItem } from './search-props';
import { useSetSearchFilters } from './useSearchFilters';
import { tString, useLanguage } from '@/intl/client';
import { languages as translations } from '@/intl/translations';
import { type ClassValue, tcls } from '@/lib/tailwind';

/** Tailwind's `xl`, from which the sidebar shows the filters instead of the button. */
const SIDEBAR_BREAKPOINT = 1280;

/** What the full-screen search's filters show and check. */
export interface SearchFiltersScope {
    /** The site's sections, or the one being read on a site without sections. */
    sections: SearchSectionItem[];
    filters: SearchFilters;
    withSections: boolean;
}

type SearchFilterAvailability = ReturnType<typeof getSearchFilterAvailability>;

/** Values that would search nothing are disabled, not hidden, so the list never changes shape. */
export const SearchFullScreenSidebar = React.memo(function SearchFullScreenSidebar(props: {
    scope: SearchFiltersScope;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const { sections, filters, withSections } = scope;
    const language = useLanguage();
    const setSearchFilters = useSetSearchFilters();
    const setFilters = (next: SearchFilters) =>
        setSearchFilters(normalizeSearchFilters({ filters: next, sections }));

    const availability = getSearchFilterAvailability({ filters, sections });
    const siteLanguages = getSearchLanguages(sections);
    // Without sections to nest them under, the versions of the one being read stand on their own.
    const versions = withSections
        ? []
        : flattenSearchSections(sections).flatMap((section) =>
              getSearchVersionOptions(section.variants ?? [])
          );
    const listFormat = new Intl.ListFormat(language.locale, { type: 'disjunction' });
    const notInLanguages = tString(
        language,
        'search_filter_unavailable_in_language',
        listFormat.format(
            filters.langs.map(
                (lang) =>
                    getLanguageLabel({
                        lang,
                        title: siteLanguages.find((item) => item.lang === lang)?.title,
                    }).label
            )
        )
    );
    // What a greyed-out language is missing from: the sections checked, or the versions without sections.
    const notInSections = tString(
        language,
        'search_filter_unavailable_in_section',
        listFormat.format(
            withSections
                ? flattenSearchSections(sections)
                      .filter(
                          (section) =>
                              isSearchSectionItemChecked({ item: section, filters }) === true
                      )
                      .map((section) => section.title)
                : versions
                      .filter((option) => isSearchVersionChecked({ option, filters }))
                      .map((option) => option.title)
        )
    );

    const hasFilters = hasSearchFilters(filters);

    return (
        <div className={tcls('flex flex-col gap-5', className)}>
            {/* As tall as the Ask AI row beside it, so both columns start on one line. */}
            <div className="flex h-11 shrink-0 items-center justify-between gap-2">
                <span className="text-base font-medium text-tint">
                    {tString(language, 'search_filters')}
                </span>
                {/* Always there, so checking the first filter moves nothing. */}
                <Button
                    variant="blank"
                    size="xsmall"
                    label={tString(language, 'clear')}
                    disabled={!hasFilters}
                    className="-my-1 text-tint-subtle disabled:bg-transparent disabled:text-tint-subtle/6"
                    onClick={() => setFilters(NO_SEARCH_FILTERS)}
                />
            </div>
            {withSections ? (
                <FilterGroup label={tString(language, 'search_filter_sections')}>
                    <FilterRow
                        label={tString(language, 'search_scope_section_all')}
                        leading={<Icon icon="books" className="size-3" />}
                        checked={filters.sections.length === 0 && filters.variants.length === 0}
                        onCheckedChange={() =>
                            setFilters({ ...filters, sections: [], variants: [] })
                        }
                    />
                    <SectionFilters
                        items={sections}
                        filters={filters}
                        availability={availability}
                        unavailableReason={notInLanguages}
                        onChange={setFilters}
                    />
                </FilterGroup>
            ) : null}
            {versions.length > 0 ? (
                <FilterGroup label={tString(language, 'search_filter_variants')}>
                    <VersionFilters
                        versions={versions}
                        filters={filters}
                        availability={availability}
                        unavailableReason={notInLanguages}
                        onChange={setFilters}
                    />
                </FilterGroup>
            ) : null}
            {siteLanguages.length > 0 ? (
                <FilterGroup label={tString(language, 'search_filter_languages')}>
                    {siteLanguages.map(({ lang, title }) => {
                        const { flag, label } = getLanguageLabel({ lang, title });
                        const available = availability.language(lang);
                        return (
                            <FilterRow
                                key={lang}
                                label={label}
                                leading={flag}
                                checked={filters.langs.includes(lang)}
                                unavailableReason={available ? undefined : notInSections}
                                disabled={!available}
                                onCheckedChange={(checked) =>
                                    setFilters(toggleSearchLanguage({ filters, lang, checked }))
                                }
                            />
                        );
                    })}
                </FilterGroup>
            ) : null}
        </div>
    );
});

/** The filters on screens too narrow to show them beside the results, behind a button. */
export function SearchFiltersButton(props: { scope: SearchFiltersScope; className?: ClassValue }) {
    const { scope, className } = props;
    const language = useLanguage();
    const [open, setOpen] = React.useState(false);
    const buttonRef = React.useRef<HTMLButtonElement | HTMLAnchorElement>(null);
    const withButton = useIsMobile(SIDEBAR_BREAKPOINT);

    // Widening the window hides the button: close its popover rather than leave it detached.
    React.useEffect(() => {
        if (!withButton) {
            setOpen(false);
        }
    }, [withButton]);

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
                aria-haspopup="dialog"
                onClick={() => setOpen((current) => !current)}
            />
            {hasSearchFilters(scope.filters) ? (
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
                popupProps={{
                    className: 'w-72 p-3',
                    'aria-label': tString(language, 'search_filters'),
                }}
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
        const available = availability.section(item);
        const versions =
            item.object === 'site-section' ? getSearchVersionOptions(item.variants ?? []) : [];

        return (
            <React.Fragment key={item.id}>
                <FilterRow
                    label={item.title}
                    leading={
                        <SectionIcon
                            icon={
                                (item.icon ??
                                    (item.object === 'site-section-group'
                                        ? 'layer-group'
                                        : 'crosshairs')) as IconName
                            }
                            className="size-3"
                        />
                    }
                    checked={checked}
                    unavailableReason={available ? undefined : unavailableReason}
                    onCheckedChange={(next) =>
                        onChange(
                            toggleSearchSection({
                                filters: available ? filters : { ...filters, langs: [] },
                                item,
                                checked: next,
                            })
                        )
                    }
                />
                {item.object === 'site-section-group' || versions.length > 0 ? (
                    // The line runs under the middle of the parent's icon tile.
                    <div className="ml-[11px] flex flex-col gap-y-0.5 border-l border-tint-subtle pl-3">
                        {item.object === 'site-section-group' ? (
                            <SectionFilters {...props} items={item.children} />
                        ) : (
                            <VersionFilters
                                versions={versions}
                                filters={filters}
                                availability={availability}
                                unavailableReason={unavailableReason}
                                onChange={onChange}
                            />
                        )}
                    </div>
                ) : null}
            </React.Fragment>
        );
    });
}

function VersionFilters(props: {
    versions: SearchVersionOption[];
    filters: SearchFilters;
    availability: SearchFilterAvailability;
    unavailableReason: string;
    onChange: (filters: SearchFilters) => void;
}) {
    const { versions, filters, availability, unavailableReason, onChange } = props;

    return versions.map((option) => {
        const available = availability.version(option);
        return (
            <FilterRow
                key={option.title}
                label={option.title}
                checked={isSearchVersionChecked({ option, filters })}
                unavailableReason={available ? undefined : unavailableReason}
                onCheckedChange={(checked) =>
                    onChange(
                        toggleSearchVersion({
                            filters: available ? filters : { ...filters, langs: [] },
                            option,
                            checked,
                        })
                    )
                }
            />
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
                className="pb-1.5 font-heading text-xs font-semibold uppercase tracking-wide text-tint-subtle"
            >
                {label}
            </div>
            {children}
        </div>
    );
}

/** A filter value as a row of the site's navigation: checked, it takes the primary tint and a check. */
function FilterRow(props: {
    label: string;
    /** An icon or a flag, in a small tile before the label. */
    leading?: React.ReactNode;
    checked: boolean | 'mixed';
    /** Why it searches nothing with the other filters: greyed out, with the reason on hover. */
    unavailableReason?: string;
    /** Refuses clicks; without it, a greyed-out value is still checked on click. */
    disabled?: boolean;
    onCheckedChange: (checked: boolean) => void;
}) {
    const { label, leading, checked, unavailableReason, disabled = false, onCheckedChange } = props;

    return (
        <Tooltip label={unavailableReason} disabled={!unavailableReason} side="right">
            <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                // Not `disabled`, so it still takes the hover that shows why.
                aria-disabled={disabled || undefined}
                onClick={() => {
                    if (!disabled) {
                        onCheckedChange(checked !== true);
                    }
                }}
                className={tcls(
                    '-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors',
                    checked === true ? 'bg-primary font-medium text-primary-strong' : 'text-tint',
                    unavailableReason ? 'opacity-7' : null,
                    disabled
                        ? 'cursor-not-allowed'
                        : checked === true
                          ? 'hover:bg-primary-hover'
                          : 'hover:bg-tint-hover hover:text-tint-strong'
                )}
            >
                {leading ? (
                    <span
                        className={tcls(
                            'flex size-5.5 shrink-0 items-center justify-center rounded-md text-xs',
                            checked === true
                                ? 'bg-primary-active text-primary-strong'
                                : 'bg-tint-subtle text-tint-subtle'
                        )}
                    >
                        {leading}
                    </span>
                ) : null}
                <span className="min-w-0 flex-1">{label}</span>
                <Icon
                    icon={checked === 'mixed' ? 'minus' : 'check'}
                    className={tcls(
                        'size-3 shrink-0 text-primary-subtle',
                        checked ? null : 'invisible'
                    )}
                />
            </button>
        </Tooltip>
    );
}

/** A language's flag, and its label without the flag a variant's title may start with. */
function getLanguageLabel(input: { lang: string; title: string | undefined }) {
    const { lang, title } = input;
    const metadata = translations[lang as keyof typeof translations];
    const withFlag = title?.match(/^(\p{Regional_Indicator}{2})\s*(.+)$/u);

    return {
        flag: withFlag?.[1] ?? metadata?.flag,
        label: withFlag?.[2] ?? title ?? metadata?.language ?? lang,
    };
}
