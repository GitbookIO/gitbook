'use client';

import React from 'react';

import { Button, DropdownMenu, DropdownMenuItem, ToggleChevron } from '../primitives';
import { ScrollContainer } from '../primitives/ScrollContainer';
import { SECTION_TAB_ACTIVE_CLASSNAME } from '../SiteSections/SiteSectionTabs';
import {
    findSearchSectionItem,
    type SearchSectionGroup,
    type SearchSectionItem,
} from './search-props';
import type { SearchVariantPick } from './search-variants';
import {
    type SearchScopeControlProps,
    SearchSectionGroupMenuItems,
    getSearchSectionScope,
    useSearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { useSearchVariantFilter } from './useSearchVariantFilter';
import { tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * Tabs under the full-screen search's input: the sections it searches, like the site's own section
 * tabs, and the languages and variants at their end on screens too narrow to show them beside the
 * results.
 */
export const SearchFullScreenTabs = React.memo(function SearchFullScreenTabs(props: {
    scope: SearchScopeControlProps;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const language = useLanguage();
    const selection = useSearchScopeSelection(scope);
    const setSearchScope = useSetSearchScope();
    const variantFilter = useSearchVariantFilter(scope, selection);
    const { selectedSectionId } = selection;

    return (
        <div className={tcls('flex items-center gap-4', className)}>
            {scope.withSections ? (
                <ScrollContainer
                    orientation="horizontal"
                    role="group"
                    aria-label={tString(language, 'search_filter_sections')}
                    className="-ml-3"
                    active='[data-active="true"]'
                    followActive
                >
                    <SearchTab
                        label={tString(language, 'search_scope_section_all')}
                        active={selection.searchesAllSections}
                        onClick={() =>
                            setSearchScope('default', null, variantFilter?.pickFor(null))
                        }
                    />
                    {scope.sections.map((item) =>
                        item.object === 'site-section-group' ? (
                            <SearchGroupTab
                                key={item.id}
                                group={item}
                                currentSectionId={scope.section?.id}
                                selectedSectionId={selectedSectionId}
                                pickFor={variantFilter?.pickFor}
                            />
                        ) : (
                            <SearchTab
                                key={item.id}
                                label={item.title}
                                icon={item.icon}
                                active={item.id === selectedSectionId}
                                onClick={() =>
                                    setSearchScope(
                                        ...getSearchSectionScope(item, scope.section?.id),
                                        variantFilter?.pickFor(item)
                                    )
                                }
                            />
                        )
                    )}
                </ScrollContainer>
            ) : (
                <div className="grow" />
            )}
            {variantFilter ? (
                <div className="flex shrink-0 items-center text-sm text-tint xl:hidden">
                    {variantFilter.languages.length > 0 ? (
                        <DropdownMenu
                            button={
                                <Button
                                    variant="blank"
                                    size="small"
                                    label={
                                        variantFilter.languages.find(
                                            ({ lang }) => lang === variantFilter.language
                                        )?.label ?? variantFilter.language
                                    }
                                    trailing={<ToggleChevron />}
                                />
                            }
                        >
                            {variantFilter.languages.map(({ lang, label, disabled }) => (
                                <DropdownMenuItem
                                    key={lang}
                                    active={lang === variantFilter.language}
                                    disabled={disabled}
                                    onClick={() => variantFilter.pickLanguage(lang)}
                                >
                                    <span className="text-tint-strong">{label}</span>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenu>
                    ) : null}
                    {variantFilter.variantsInLanguage.length > 0 ? (
                        <DropdownMenu
                            button={
                                <Button
                                    variant="blank"
                                    size="small"
                                    label={
                                        variantFilter.variantsInLanguage.find(
                                            (variant) => variant.id === variantFilter.variantId
                                        )?.title ?? tString(language, 'search_scope_variant_all')
                                    }
                                    trailing={<ToggleChevron />}
                                />
                            }
                        >
                            <DropdownMenuItem
                                active={variantFilter.variantId === null}
                                onClick={variantFilter.pickAllVariants}
                            >
                                <span className="text-tint-strong">
                                    {tString(language, 'search_scope_variant_all')}
                                </span>
                            </DropdownMenuItem>
                            {variantFilter.variantsInLanguage.map((variant) => (
                                <DropdownMenuItem
                                    key={variant.id}
                                    active={variant.id === variantFilter.variantId}
                                    onClick={() => variantFilter.pickVariant(variant.id)}
                                >
                                    <span className="text-tint-strong">{variant.title}</span>
                                </DropdownMenuItem>
                            ))}
                        </DropdownMenu>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
});

/**
 * A section group, whose menu searches the whole group or one of its sections. While one is picked,
 * the tab is named after it.
 */
function SearchGroupTab(props: {
    group: SearchSectionGroup;
    currentSectionId: string | undefined;
    selectedSectionId: string | undefined;
    pickFor: ((item: SearchSectionItem) => SearchVariantPick) | undefined;
}) {
    const { group, currentSectionId, selectedSectionId, pickFor } = props;
    const selectedItem = selectedSectionId
        ? findSearchSectionItem([group], selectedSectionId)
        : undefined;

    return (
        <DropdownMenu
            button={
                <SearchTab
                    label={selectedItem?.title ?? group.title}
                    icon={selectedItem?.icon ?? group.icon}
                    active={Boolean(selectedItem)}
                    trailing={<ToggleChevron />}
                />
            }
        >
            <SearchSectionGroupMenuItems
                group={group}
                currentSectionId={currentSectionId}
                selectedSectionId={selectedSectionId}
                pickFor={pickFor}
            />
        </DropdownMenu>
    );
}

const SearchTab = React.forwardRef(function SearchTab(
    props: Omit<React.ComponentProps<typeof Button>, 'variant' | 'size'> & { active: boolean },
    ref: React.Ref<HTMLButtonElement | HTMLAnchorElement>
) {
    const { active, className, ...rest } = props;

    return (
        <Button
            ref={ref}
            variant="blank"
            size="small"
            active={active}
            {...rest}
            className={tcls(
                'group/dropdown relative my-1.5 shrink-0 overflow-visible',
                active ? SECTION_TAB_ACTIVE_CLASSNAME : null,
                className
            )}
        />
    );
});
