import assertNever from 'assert-never';

import type { SiteExternalLink, SiteSection, SiteSectionGroup, SiteSpace } from '@gitbook/api';

import type { GitBookSiteContext, SiteSections, SiteStructureNode } from '@/lib/context';
import { toEmbeddableLinkForPublishedContent } from '@/lib/embeddable-linker';
import {
    getLocalizedDescription,
    getLocalizedTitle,
    getSectionURL,
    getSiteSpaceURL,
    normalizeLanguage,
} from '@/lib/sites';

export type ClientSiteSections = {
    list: ClientSiteStructureNode[];
    current: ClientSiteSection;
};

export type ClientSiteSection = Pick<
    SiteSection,
    'id' | 'title' | 'description' | 'icon' | 'object'
> & {
    url: string;
};

export type ClientSiteSectionGroup = Pick<SiteSectionGroup, 'id' | 'title' | 'icon' | 'object'> & {
    children: ClientSiteStructureNode[];
};

export type ClientSiteExternalLink = Pick<
    SiteExternalLink,
    'id' | 'title' | 'description' | 'icon' | 'object' | 'url'
>;

export type ClientSiteNavigationItem = ClientSiteSection | ClientSiteExternalLink;
export type ClientSiteStructureNode = ClientSiteNavigationItem | ClientSiteSectionGroup;

/**
 * Encode the list of site sections into the data to be rendered in the client.
 */
export function encodeClientSiteSections(
    context: GitBookSiteContext,
    sections: SiteSections,
    options?: { asEmbeddable?: boolean }
) {
    const { list, current } = sections;
    const currentLanguage = context.locale;
    const asEmbeddable = Boolean(options?.asEmbeddable);

    const clientSections: ClientSiteStructureNode[] = [];

    for (const item of list) {
        switch (item.object) {
            case 'site-section-group': {
                const children = encodeChildren(context, item.children, asEmbeddable);

                // Skip empty groups
                if (children.length === 0) {
                    continue;
                }

                clientSections.push({
                    id: item.id,
                    title: getLocalizedTitle(item, currentLanguage),
                    icon: item.icon,
                    object: item.object,
                    children,
                });
                continue;
            }
            case 'site-section': {
                clientSections.push(encodeSection(context, item, asEmbeddable));
                continue;
            }
            case 'site-external-link': {
                clientSections.push(encodeExternalLink(context, item));
                continue;
            }
            default:
                assertNever(item, 'Unknown site section object type');
        }
    }

    return {
        list: clientSections,
        current: encodeSection(context, current, asEmbeddable),
    };
}

function encodeChildren(
    context: GitBookSiteContext,
    children: SiteStructureNode[],
    asEmbeddable: boolean
): ClientSiteStructureNode[] {
    const clientChildren: ClientSiteStructureNode[] = [];
    const currentLanguage = context.locale;

    for (const child of children) {
        switch (child.object) {
            case 'site-section': {
                clientChildren.push(encodeSection(context, child, asEmbeddable));
                break;
            }
            case 'site-section-group': {
                const nestedChildren = encodeChildren(context, child.children, asEmbeddable);

                // Skip empty groups
                if (nestedChildren.length === 0) {
                    continue;
                }

                clientChildren.push({
                    id: child.id,
                    title: getLocalizedTitle(child, currentLanguage),
                    icon: child.icon,
                    object: child.object,
                    children: nestedChildren,
                });
                break;
            }
            case 'site-external-link': {
                clientChildren.push(encodeExternalLink(context, child));
                break;
            }
            default:
                assertNever(child, 'Unknown site section object type');
        }
    }

    return clientChildren;
}

function encodeExternalLink(context: GitBookSiteContext, link: SiteExternalLink) {
    const currentLanguage = context.locale;
    return {
        id: link.id,
        title: getLocalizedTitle(link, currentLanguage),
        description: getLocalizedDescription(link, currentLanguage),
        icon: link.icon,
        object: link.object,
        url: link.url,
    };
}

function encodeSection(context: GitBookSiteContext, section: SiteSection, asEmbeddable: boolean) {
    const currentLanguage = context.locale;
    return {
        id: section.id,
        title: getLocalizedTitle(section, currentLanguage),
        description: getLocalizedDescription(section, currentLanguage),
        icon: section.icon,
        object: section.object,
        url: findBestTargetURL(context, section, asEmbeddable),
    };
}

/**
 * Find the best site space to navigate to for a given section:
 * 1. If the section has a single site space, use it.
 * 2. Consider visible site spaces, preferring those with the same language as the current one.
 * 3. If a site space has the same title (variant name) as the current one, return it.
 * 4. Otherwise, if a site space has the same path as the current one, return it.
 * 5. Otherwise, return the default (or first) language match.
 * 6. Otherwise, use the section URL unless its default is hidden and a visible variant exists.
 */
export function findBestTargetURL(
    context: GitBookSiteContext,
    section: SiteSection,
    asEmbeddable = false
) {
    const { siteSpace: currentSiteSpace } = context;

    const availableSiteSpaces = section.siteSpaces.filter((siteSpace) => !siteSpace.hidden);

    if (section.siteSpaces.length === 1 || availableSiteSpaces.length === 0) {
        return getTargetURLForSection(context, section, asEmbeddable);
    }

    const sameLanguageMatches = availableSiteSpaces.filter((siteSpace) =>
        areSiteSpacesSameLanguage(siteSpace, currentSiteSpace)
    );
    const possibleMatches =
        sameLanguageMatches.length > 0 ? sameLanguageMatches : availableSiteSpaces;

    const bestMatch =
        possibleMatches.find((siteSpace) => areSiteSpacesSameTitle(siteSpace, currentSiteSpace)) ??
        possibleMatches.find((siteSpace) => areSiteSpacesEquivalent(siteSpace, currentSiteSpace)) ??
        sameLanguageMatches.find((siteSpace) => siteSpace.default) ??
        sameLanguageMatches[0];

    if (bestMatch) {
        return getTargetURLForSiteSpace(context, bestMatch, asEmbeddable);
    }

    const hiddenDefault = section.siteSpaces.some(
        (siteSpace) => siteSpace.default && siteSpace.hidden
    );
    const visibleFallback = hiddenDefault ? availableSiteSpaces[0] : undefined;
    return visibleFallback
        ? getTargetURLForSiteSpace(context, visibleFallback, asEmbeddable)
        : getTargetURLForSection(context, section, asEmbeddable);
}

function getTargetURLForSection(
    context: GitBookSiteContext,
    section: SiteSection,
    asEmbeddable: boolean
) {
    if (asEmbeddable && section.urls.published) {
        return toEmbeddableLinkForPublishedContent(context.linker, section.urls.published, '');
    }

    return getSectionURL(context, section);
}

export function getTargetURLForSiteSpace(
    context: GitBookSiteContext,
    siteSpace: SiteSpace,
    asEmbeddable: boolean
) {
    if (asEmbeddable && siteSpace.urls.published) {
        return toEmbeddableLinkForPublishedContent(context.linker, siteSpace.urls.published, '');
    }

    return getSiteSpaceURL(context, siteSpace);
}

/**
 * Test if 2 site spaces are equivalent.
 */
function areSiteSpacesEquivalent(siteSpace1: SiteSpace, siteSpace2: SiteSpace) {
    return siteSpace1.path === siteSpace2.path;
}

/**
 * Test if 2 site spaces have the same variant name, ignoring case and surrounding whitespace.
 */
function areSiteSpacesSameTitle(siteSpace1: SiteSpace, siteSpace2: SiteSpace) {
    return normalizeTitle(siteSpace1.title) === normalizeTitle(siteSpace2.title);
}

function normalizeTitle(title: string) {
    return title.trim().toLowerCase();
}

function areSiteSpacesSameLanguage(siteSpace1: SiteSpace, siteSpace2: SiteSpace) {
    return (
        normalizeLanguage(siteSpace1.space.language) ===
        normalizeLanguage(siteSpace2.space.language)
    );
}
