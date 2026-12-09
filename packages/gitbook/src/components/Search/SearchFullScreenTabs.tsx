'use client';

import React from 'react';

import {
    Button,
    DropdownMenu,
    DropdownMenuItem,
    DropdownMenuSeparator,
    ToggleChevron,
} from '../primitives';
import { ScrollContainer } from '../primitives/ScrollContainer';
import { findSearchSectionItem, type SearchSectionGroup } from './search-props';
import {
    type SearchScopeControlProps,
    SearchScopeVariantControl,
    SearchSectionMenuItem,
    getSearchSectionScope,
    useSearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { t, tString, useLanguage } from '@/intl/client';
import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * Tabs under the full-screen search's input: the sections it searches, like the site's own section
 * tabs, and the variants at their end.
 */
export function SearchFullScreenTabs(props: {
    scope: SearchScopeControlProps;
    className?: ClassValue;
}) {
    const { scope, className } = props;
    const language = useLanguage();
    const selection = useSearchScopeSelection(scope);
    const setSearchScope = useSetSearchScope();
    const selectedSectionId = selection.searchesAllSections
        ? undefined
        : selection.selectedSection?.id;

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
                        onClick={() => setSearchScope('default', null)}
                    />
                    {scope.sections.map((item) =>
                        item.object === 'site-section-group' ? (
                            <SearchGroupTab
                                key={item.id}
                                group={item}
                                currentSectionId={scope.section?.id}
                                selectedSectionId={selectedSectionId}
                            />
                        ) : (
                            <SearchTab
                                key={item.id}
                                label={item.title}
                                icon={item.icon}
                                active={item.id === selectedSectionId}
                                onClick={() =>
                                    setSearchScope(
                                        ...getSearchSectionScope(item, scope.section?.id)
                                    )
                                }
                            />
                        )
                    )}
                </ScrollContainer>
            ) : (
                <div className="grow" />
            )}
            {selection.withVariantControl ? (
                <div className="shrink-0 text-sm text-tint">
                    <SearchScopeVariantControl selection={selection} {...scope} />
                </div>
            ) : null}
        </div>
    );
}

/**
 * A section group, whose menu searches the whole group or one of its sections. While one is picked,
 * the tab is named after it.
 */
function SearchGroupTab(props: {
    group: SearchSectionGroup;
    currentSectionId: string | undefined;
    selectedSectionId: string | undefined;
}) {
    const { group, currentSectionId, selectedSectionId } = props;
    const language = useLanguage();
    const setSearchScope = useSetSearchScope();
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
            <DropdownMenuItem
                leadingIcon={group.icon ?? 'layer-group'}
                active={group.id === selectedSectionId}
                onClick={() => setSearchScope(...getSearchSectionScope(group, currentSectionId))}
            >
                <span className="text-tint-strong">
                    {t(language, 'search_scope_section_group_all', group.title)}
                </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {group.children.map((child) => (
                <SearchSectionMenuItem
                    key={child.id}
                    item={child}
                    currentSectionId={currentSectionId}
                    selectedSectionId={selectedSectionId}
                />
            ))}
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
                active
                    ? 'after:contents-[] after:-bottom-1.5 bg-transparent text-primary-subtle after:absolute after:inset-x-3 after:h-0.5 after:bg-primary-9'
                    : null,
                className
            )}
        />
    );
});
