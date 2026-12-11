'use client';

import {
    Button,
    DropdownMenu,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownSubMenu,
    ToggleChevron,
} from '../primitives';
import { setLastSearchScope } from './last-scope';
import {
    findSearchSectionItem,
    type SearchSection,
    type SearchSectionGroup,
    type SearchSectionItem,
    type SearchVariant,
} from './search-props';
import type { SearchVariantPick } from './search-variants';
import { type SearchScope, useSearchState, useSetSearchState } from './useSearch';
import { useCurrentContent } from '@/components/hooks';
import { t, tString, useLanguage } from '@/intl/client';

export interface SearchScopeControlProps {
    spaceTitle: string;
    siteSpaceId: string;
    /** Variants of the section being read, for the full-screen search's filters. */
    variants: SearchVariant[];
    section?: SearchSection;
    sections: SearchSectionItem[];
    withVariants: boolean;
    withSiteVariants: boolean;
    withSections: boolean;
    onNonDefaultVersion: boolean;
}

/**
 * Toolbar to toggle between search modes (global or scoped to a space).
 * Only visible when the space is in a collection.
 */
export function SearchScopeControl(props: SearchScopeControlProps) {
    const { withSections } = props;

    const state = useSearchState();
    const selection = useSearchScopeSelection(props);

    if (!state?.open) {
        return null;
    }

    return (
        <div className="flex items-center">
            <SearchScopeTitle />
            {withSections ? <SearchScopeSectionControl selection={selection} {...props} /> : null}
            {selection.withVariantControl ? (
                <SearchScopeVariantControl selection={selection} {...props} />
            ) : null}
        </div>
    );
}

/**
 * The scope of the search as its controls show it, shared by the toolbar and the full-screen
 * search's filters.
 */
export function useSearchScopeSelection(props: SearchScopeControlProps) {
    const { section, sections, withVariants, withSections, onNonDefaultVersion } = props;
    const state = useSearchState();
    const scope = state?.scope ?? 'default';

    // Whether to include all variants in the search
    const sectionScopeIsExtended = ['default', 'all'].includes(scope);
    const variantScopeIsExtended = ['extended', 'all'].includes(scope);
    const independentlySelectedSection = state?.section
        ? findSearchSectionItem(sections, state.section)
        : undefined;
    // A selected section group spans several sections, so the variant control doesn't apply.
    const hasIndependentlySelectedSection = Boolean(
        independentlySelectedSection && independentlySelectedSection.id !== section?.id
    );
    const searchesAllSections = sectionScopeIsExtended && !independentlySelectedSection;
    // Picking the current version keeps searching every section when it already does.
    const currentVariantScope: SearchScope =
        withSections && scope !== 'default' ? 'current' : 'default';

    const selectedSection = independentlySelectedSection ?? section;

    return {
        searchesAllSections,
        selectedSection,
        /** The section picked in the search, if any: none while it searches every section. */
        selectedSectionId: searchesAllSections ? undefined : selectedSection?.id,
        variantScopeIsExtended,
        // Readers on an older version see it even across sections, and can widen the search.
        withVariantControl:
            withVariants &&
            !hasIndependentlySelectedSection &&
            (!withSections || !sectionScopeIsExtended || onNonDefaultVersion),
        currentVariantScope,
    };
}

/**
 * Scope that searches a section or section group picked in the search: the current section is
 * searched in its current variant only.
 */
export function getSearchSectionScope(
    item: SearchSectionItem,
    currentSectionId: string | undefined
): [scope: SearchScope, section: string | null] {
    return item.object === 'site-section' && item.id === currentSectionId
        ? ['current', null]
        : ['extended', item.id];
}

/**
 * Set the scope picked in the search, and remember it for the next searches on the site.
 * Without a `section`, the selected section is kept; a variant or language picked is not.
 */
export function useSetSearchScope() {
    const { siteId } = useCurrentContent();
    const state = useSearchState();
    const setSearchState = useSetSearchState();

    return (scope: SearchScope, section = state?.section ?? null, pick: SearchVariantPick = {}) => {
        const value = { scope, section, variant: pick.variant ?? null, lang: pick.lang ?? null };
        setLastSearchScope(siteId, value);
        setSearchState((prev) => (prev ? { ...prev, ...value } : null));
    };
}

function SearchScopeTitle() {
    const language = useLanguage();
    return <span className="mr-1">{t(language, 'search_scope_title')}</span>;
}

export type SearchScopeSelection = ReturnType<typeof useSearchScopeSelection>;

function SearchScopeSectionControl(
    props: SearchScopeControlProps & { selection: SearchScopeSelection }
) {
    const { selection, section, sections } = props;
    const { searchesAllSections, selectedSection, selectedSectionId } = selection;

    const language = useLanguage();
    const setSearchScope = useSetSearchScope();

    return (
        <DropdownMenu
            button={
                <Button
                    variant="blank"
                    size="small"
                    className="text-tint-strong"
                    icon={searchesAllSections ? undefined : selectedSection?.icon}
                    label={tString(
                        language,
                        searchesAllSections
                            ? 'search_scope_section_all'
                            : 'search_scope_section_current',
                        selectedSection?.title ?? ''
                    )}
                    trailing={<ToggleChevron />}
                />
            }
        >
            <DropdownMenuItem
                leadingIcon="infinity"
                className="gap-3"
                active={searchesAllSections}
                onClick={() => setSearchScope('default', null)}
            >
                <div className="flex flex-col">
                    <span className="text-tint-strong">
                        {t(language, 'search_scope_section_all')}
                    </span>
                    <span className="text-xs text-tint-subtle">
                        {t(language, 'search_scope_section_all_description')}
                    </span>
                </div>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {sections.map((item) => (
                <SearchSectionMenuItem
                    key={item.id}
                    item={item}
                    currentSectionId={section?.id}
                    selectedSectionId={selectedSectionId}
                />
            ))}
        </DropdownMenu>
    );
}

/** A section in the scope menus, or a section group as a submenu of its sections. */
export function SearchSectionMenuItem(props: {
    item: SearchSectionItem;
    currentSectionId?: string;
    selectedSectionId?: string;
    /** The variant or language to pick with the item. */
    pickFor?: (item: SearchSectionItem) => SearchVariantPick;
}) {
    const { item, currentSectionId, selectedSectionId, pickFor } = props;
    const setSearchScope = useSetSearchScope();

    if (item.object === 'site-section-group') {
        return (
            <DropdownSubMenu
                label={item.title}
                leadingIcon={item.icon ?? 'layer-group'}
                active={Boolean(
                    selectedSectionId && findSearchSectionItem([item], selectedSectionId)
                )}
            >
                <SearchSectionGroupMenuItems
                    group={item}
                    currentSectionId={currentSectionId}
                    selectedSectionId={selectedSectionId}
                    pickFor={pickFor}
                />
            </DropdownSubMenu>
        );
    }

    return (
        <DropdownMenuItem
            leadingIcon={item.icon ?? 'crosshairs'}
            active={item.id === selectedSectionId}
            onClick={() =>
                setSearchScope(...getSearchSectionScope(item, currentSectionId), pickFor?.(item))
            }
        >
            <span className="text-tint-strong">{item.title}</span>
        </DropdownMenuItem>
    );
}

/** The items of a section group's menu: the whole group, then each of its sections. */
export function SearchSectionGroupMenuItems(props: {
    group: SearchSectionGroup;
    currentSectionId?: string;
    selectedSectionId?: string;
    /** The variant or language to pick with an item. */
    pickFor?: (item: SearchSectionItem) => SearchVariantPick;
}) {
    const { group, currentSectionId, selectedSectionId, pickFor } = props;
    const language = useLanguage();
    const setSearchScope = useSetSearchScope();

    return (
        <>
            <DropdownMenuItem
                leadingIcon={group.icon ?? 'layer-group'}
                active={group.id === selectedSectionId}
                onClick={() =>
                    setSearchScope(
                        ...getSearchSectionScope(group, currentSectionId),
                        pickFor?.(group)
                    )
                }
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
                    pickFor={pickFor}
                />
            ))}
        </>
    );
}

/** Menu to search the current variant only, or every variant. */
export function SearchScopeVariantControl(
    props: SearchScopeControlProps & { selection: SearchScopeSelection }
) {
    const { selection, spaceTitle } = props;
    const { variantScopeIsExtended: isExtended, currentVariantScope } = selection;

    const language = useLanguage();
    const setSearchScope = useSetSearchScope();

    return (
        <DropdownMenu
            button={
                <Button
                    variant="blank"
                    size="small"
                    label={tString(
                        language,
                        isExtended ? 'search_scope_variant_all' : 'search_scope_variant_current',
                        spaceTitle ?? ''
                    )}
                    trailing={<ToggleChevron />}
                />
            }
        >
            <DropdownMenuItem
                className="gap-3"
                active={!isExtended}
                onClick={() => setSearchScope(currentVariantScope)}
            >
                <div className="flex flex-col">
                    <span className="text-tint-strong">
                        {t(language, 'search_scope_variant_current', spaceTitle ?? '')}
                    </span>
                    <span className="text-xs text-tint-subtle">
                        {t(language, 'search_scope_variant_current_description')}
                    </span>
                </div>
            </DropdownMenuItem>
            <DropdownMenuItem
                className="gap-3"
                active={isExtended}
                onClick={() => setSearchScope('extended')}
            >
                <div className="flex flex-col">
                    <span className="text-tint-strong">
                        {t(language, 'search_scope_variant_all')}
                    </span>
                    <span className="text-xs text-tint-subtle">
                        {t(language, 'search_scope_variant_all_description')}
                    </span>
                </div>
            </DropdownMenuItem>
        </DropdownMenu>
    );
}
