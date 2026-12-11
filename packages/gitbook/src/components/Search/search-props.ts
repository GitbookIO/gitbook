import type { SiteExternalLink, SiteSection, SiteSectionGroup, SiteSpace } from '@gitbook/api';

import { hasMultipleSiteSections } from '../SiteSections';
import type { GitBookSiteContext } from '@/lib/context';
import { getSearchSpaceLookup } from '@/lib/search';
import type { DirectSearchProps } from '@/lib/search-results';
import { getLocalizedTitle, normalizeLanguage } from '@/lib/sites';

/** A variant the full-screen search's filters can narrow a section to. */
export type SearchVariant = {
    id: string;
    title: string;
    /** Language code, English for a space without one, as in the site's language picker. */
    language: string;
    default: boolean;
};

export type SearchSection = Pick<SiteSection, 'id' | 'icon' | 'object'> & {
    title: string;
    /** Variants searched when the section is selected, see {@link getSectionSearchSiteSpaces}. */
    siteSpaceIds: string[];
    /** The section's variants, for the full-screen search's filters, see {@link getSearchVariants}. */
    variants?: SearchVariant[];
};

export type SearchSectionGroup = Pick<SiteSectionGroup, 'id' | 'icon' | 'object'> & {
    title: string;
    children: SearchSectionItem[];
};

export type SearchSectionItem = SearchSection | SearchSectionGroup;

export interface SearchBaseProps {
    asEmbeddable?: boolean;
    siteSpace: SiteSpace;
    siteSpaces: readonly SiteSpace[];
    withSections: boolean;
    section?: SearchSection;
    sections: SearchSectionItem[];
    withVariants: boolean;
    withSiteVariants: boolean;
    /** The reader is on a version other than the section's default, see {@link isOnNonDefaultVersion}. */
    onNonDefaultVersion: boolean;
    searchURL: string;
    /** The search takes over the screen instead of opening in a popover, as set in the site's customization. */
    withFullScreen: boolean;
    /** Variants of the section being read, for the full-screen search's filters on a site without sections. */
    variants: SearchVariant[];
}

export function getSearchBaseProps(context: GitBookSiteContext): SearchBaseProps {
    const { siteSpace, visibleSections, visibleSiteSpaces } = context;
    // @ts-expect-error -- `fullScreenSearch` isn't in the pinned @gitbook/api yet; remove when bumping it.
    const withFullScreen = context.customization.fullScreenSearch?.enabled === true;
    const sections = visibleSections
        ? encodeSearchSections({
              context,
              items: visibleSections.list,
              withVariants: withFullScreen,
          })
        : [];
    const section = visibleSections
        ? findSearchSection(sections, visibleSections.current.id)
        : undefined;

    return {
        searchURL: context.linker.toPathInSpace('~gitbook/search'),
        section,
        sections,
        siteSpace,
        siteSpaces: visibleSiteSpaces,
        withSections: hasMultipleSiteSections(visibleSections),
        withSiteVariants:
            visibleSections?.list.some(
                (section) => section.object === 'site-section' && section.siteSpaces.length > 1
            ) ?? false,
        withVariants: visibleSiteSpaces.length > 1,
        onNonDefaultVersion: isOnNonDefaultVersion(siteSpace, visibleSiteSpaces),
        withFullScreen,
        // With sections, each one carries its own variants.
        variants:
            withFullScreen && sections.length === 0
                ? getSearchVariants({ context, siteSpaces: context.siteSpaces })
                : [],
    };
}

/**
 * Variants of a section that visitors can see, plus the one being read. A section with one still
 * lists it, for the language it is in.
 */
function getSearchVariants(input: {
    context: Pick<GitBookSiteContext, 'siteSpace' | 'locale'>;
    siteSpaces: SiteSpace[];
}): SearchVariant[] {
    const { context, siteSpaces } = input;
    const visible = siteSpaces.filter(
        (siteSpace) => !siteSpace.hidden || siteSpace.id === context.siteSpace.id
    );

    return visible.map((siteSpace) => ({
        id: siteSpace.id,
        title: getLocalizedTitle(siteSpace, context.locale),
        language: normalizeLanguage(siteSpace.space.language),
        default: siteSpace.default === true,
    }));
}

/**
 * Whether the reader is on a variant other than the section's default that shares its language
 * with another one, such as an older version reached from a search engine.
 */
export function isOnNonDefaultVersion(
    siteSpace: SiteSpace,
    siteSpaces: readonly SiteSpace[]
): boolean {
    return (
        !siteSpace.default &&
        siteSpaces.some(
            (candidate) =>
                candidate.id !== siteSpace.id &&
                candidate.space.language === siteSpace.space.language
        )
    );
}

function encodeSearchSections(input: {
    context: GitBookSiteContext;
    items: (SiteSection | SiteSectionGroup | SiteExternalLink)[];
    withVariants: boolean;
}): SearchSectionItem[] {
    const { context, items, withVariants } = input;
    const sections: SearchSectionItem[] = [];

    for (const item of items) {
        switch (item.object) {
            case 'site-section':
                sections.push({
                    id: item.id,
                    icon: item.icon,
                    object: item.object,
                    title: getLocalizedTitle(item, context.locale),
                    siteSpaceIds: getSectionSearchSiteSpaces(
                        item.siteSpaces,
                        context.siteSpace
                    ).map((siteSpace) => siteSpace.id),
                    ...(withVariants
                        ? { variants: getSearchVariants({ context, siteSpaces: item.siteSpaces }) }
                        : {}),
                });
                break;
            case 'site-section-group':
                sections.push({
                    id: item.id,
                    icon: item.icon,
                    object: item.object,
                    title: getLocalizedTitle(item, context.locale),
                    children: encodeSearchSections({ context, items: item.children, withVariants }),
                });
                break;
            case 'site-external-link':
                break;
        }
    }

    return sections;
}

/**
 * Variants of a section to search, in the current language when the section has it: the one with
 * the current variant's path, or else all of them. Versions must not mix, but variants can also
 * hold distinct content (e.g. release notes).
 */
export function getSectionSearchSiteSpaces(
    siteSpaces: SiteSpace[],
    currentSiteSpace: SiteSpace
): SiteSpace[] {
    const inLanguage = (language: string | undefined) =>
        siteSpaces.filter(
            (candidate) =>
                !language || !candidate.space.language || candidate.space.language === language
        );
    const languageCompatible = inLanguage(currentSiteSpace.space.language);
    const candidates =
        languageCompatible.length > 0
            ? languageCompatible
            : inLanguage(siteSpaces.find((candidate) => candidate.default)?.space.language);
    const matching = candidates.find((candidate) => candidate.path === currentSiteSpace.path);

    return matching ? [matching] : candidates;
}

/** Find a section or a section group, at any depth. */
export function findSearchSectionItem(
    items: SearchSectionItem[],
    id: string
): SearchSectionItem | undefined {
    for (const item of items) {
        if (item.id === id) {
            return item;
        }
        if (item.object === 'site-section-group') {
            const child = findSearchSectionItem(item.children, id);
            if (child) {
                return child;
            }
        }
    }

    return undefined;
}

export function findSearchSection(
    items: SearchSectionItem[],
    sectionId: string
): SearchSection | undefined {
    const item = findSearchSectionItem(items, sectionId);
    return item?.object === 'site-section' ? item : undefined;
}

/** Site spaces searched when an item is selected: the section's, or those of every section in the group. */
export function getSearchSectionItemSiteSpaceIds(item: SearchSectionItem): string[] {
    return item.object === 'site-section'
        ? item.siteSpaceIds
        : item.children.flatMap(getSearchSectionItemSiteSpaceIds);
}

/**
 * What the browser needs to search the API directly, built from the site spaces visitors can see.
 */
export function getDirectSearchProps(context: GitBookSiteContext): DirectSearchProps | undefined {
    if (!context.directSearch) {
        return undefined;
    }

    const { organizationId, siteId } = context.directSearch;
    return {
        ...context.directSearch,
        spaces: getSearchSpaceLookup(context.structure),
        passURL: context.linker.toPathInSite('~gitbook/search-pass'),
        proxyURL: context.linker.toPathInSite(
            `~gitbook/search-direct/orgs/${organizationId}/sites/${siteId}`
        ),
    };
}
