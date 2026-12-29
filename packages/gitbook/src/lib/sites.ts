import assertNever from 'assert-never';

import type {
    LocalizedString,
    Revision,
    RevisionPageDocument,
    SiteSection,
    SiteSectionGroup,
    SiteSpace,
    SiteStructure,
    TranslationLanguage,
    SiteCustomizationSettings,
} from '@gitbook/api';

import { type GitBookLinker, linkerWithDirectPagePaths } from './links';
import {
    extractPagePath,
    getPagePaths,
    resolvePageId,
    resolvePagePath,
    resolvePagePathDocumentOrGroup,
} from './pages';
import { joinPath } from './paths';
import { flattenSectionsFromGroup } from './utils';
import { languages } from '@/intl/translations';
import type { GitBookSiteContext, SiteStructureNode } from '@/lib/context';

/**
 * Get all sections from a site structure.
 * Set the `ignoreGroups` option to true to flatten the list to only include SiteSection and to not include SiteSectionGroups.
 */
export function getSiteStructureSections(
    siteStructure: SiteStructure,
    options: { ignoreGroups: true }
): SiteSection[];
export function getSiteStructureSections(
    siteStructure: SiteStructure,
    options?: { ignoreGroups: false }
): SiteStructureNode[];
export function getSiteStructureSections(
    siteStructure: SiteStructure,
    options?: { ignoreGroups: boolean }
) {
    const { ignoreGroups } = options ?? { ignoreGroups: false };
    switch (siteStructure.type) {
        case 'siteSpaces':
            return [];
        case 'sections':
            if (!ignoreGroups) {
                return siteStructure.structure;
            }

            return siteStructure.structure.flatMap((item) => {
                switch (item.object) {
                    case 'site-section':
                        return [item];
                    case 'site-section-group':
                        return flattenSectionsFromGroup<SiteStructureNode>(item.children).filter(
                            (child): child is SiteSection => child.object === 'site-section'
                        );
                    case 'site-external-link':
                        return [];
                    default:
                        return assertNever(item, 'Unknown site structure node object type');
                }
            });
        default:
            return assertNever(siteStructure, 'Unknown site structure type');
    }
}

/**
 * Normalize a space language to a locale string.
 * Spaces without an explicit language are treated as English, matching runtime defaults.
 */
export function normalizeLanguage(language: string | undefined): string {
    return language === undefined ? languages.en.locale : language;
}

/**
 * Return the distinct normalized languages across a set of site spaces.
 */
export function getSiteSpaceLanguages(siteSpaces: SiteSpace[]): string[] {
    return [...new Set(siteSpaces.map((space) => normalizeLanguage(space.space.language)))];
}

/**
 * Filter site spaces to only include those matching the given locale
 */
export function filterSiteSpacesByLocale(
    siteSpaces: SiteSpace[],
    locale: TranslationLanguage | undefined
): SiteSpace[] {
    const variantLanguages = getSiteSpaceLanguages(siteSpaces);
    if (variantLanguages.length <= 1) {
        return siteSpaces;
    }

    const normalizedLocale = normalizeLanguage(locale);
    return siteSpaces.filter(
        (siteSpace) => normalizeLanguage(siteSpace.space.language) === normalizedLocale
    );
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
                normalizeLanguage(candidate.space.language) ===
                    normalizeLanguage(siteSpace.space.language)
        )
    );
}

/**
 * Resolve the custom home page for a site space in the current revision.
 * `pageId` isn't guaranteed to still resolve to a document (e.g. it can go stale once the target
 * page is deleted), so we fall back to `undefined` rather than throwing.
 */
export function resolveSiteSpaceCustomHomePage({ pageId }: SiteSpace, pages: Revision['pages']) {
    if (!pageId) {
        return undefined;
    }

    const resolved = resolvePageId(pages, pageId);

    // A group ID resolves to its first document, but only documents can be custom home pages.
    if (resolved?.page.id !== pageId) {
        return undefined;
    }

    return resolved;
}

/**
 * Resolve a page within a site space from its path, taking the custom home page into account.
 * `pagePath` is always relative to the site space (never a raw URL), so `''` is the only value
 * that can refer to its root — share links and base paths are stripped before this is called.
 */
export function resolveSiteSpacePagePath(
    siteSpace: SiteSpace,
    pages: Revision['pages'],
    pagePath: string
) {
    if (pagePath === '') {
        const customHomePage = resolveSiteSpaceCustomHomePage(siteSpace, pages);
        if (customHomePage) {
            return customHomePage;
        }
    }

    return resolvePagePath(pages, pagePath);
}

/**
 * Same as {@link resolveSiteSpacePagePath}, but also matches group pages (e.g. for RSS/markdown
 * routes that can render a listing page for a group).
 */
export function resolveSiteSpacePagePathDocumentOrGroup(
    siteSpace: SiteSpace,
    pages: Revision['pages'],
    pagePath: string
) {
    if (pagePath === '') {
        const customHomePage = resolveSiteSpaceCustomHomePage(siteSpace, pages);
        if (customHomePage) {
            return customHomePage;
        }
    }

    return resolvePagePathDocumentOrGroup(pages, pagePath);
}

/**
 * Return every URL path that can display a page in a site space.
 */
export function getSiteSpacePagePaths(
    siteSpace: SiteSpace,
    pages: Revision['pages'],
    page: RevisionPageDocument
): string[] {
    const customHomePage = resolveSiteSpaceCustomHomePage(siteSpace, pages);
    if (!customHomePage) {
        return getPagePaths(pages, page);
    }

    if (customHomePage.page.id === page.id) {
        return ['', page.path];
    }

    return [page.path];
}

/**
 * Keep normal page paths when a site-space root renders a custom home page.
 */
export function getLinkerForSiteSpace(
    linker: GitBookLinker,
    siteSpace: SiteSpace,
    pages: Revision['pages']
): GitBookLinker {
    if (!resolveSiteSpaceCustomHomePage(siteSpace, pages)) {
        return linker;
    }

    return linkerWithDirectPagePaths(linker);
}

/*
 * Gets all site spaces, in a site structure and overrides the title
 */
export function listAllSiteSpaces(siteStructure: SiteStructure): SiteSpace[] {
    switch (siteStructure.type) {
        case 'siteSpaces':
            return siteStructure.structure;
        case 'sections':
            return siteStructure.structure.flatMap((section) => {
                switch (section.object) {
                    case 'site-section':
                        return section.siteSpaces;
                    case 'site-section-group':
                        return flattenSectionsFromGroup<SiteStructureNode>(section.children)
                            .filter(
                                (subSection): subSection is SiteSection =>
                                    subSection.object === 'site-section'
                            )
                            .flatMap((subSection) => subSection.siteSpaces);
                    case 'site-external-link':
                        return [];
                    default:
                        return assertNever(section, 'Unknown site structure node object type');
                }
            });
        default:
            return assertNever(siteStructure, 'Unknown site structure type');
    }
}

type SiteSpaceMatch = { siteSpace: SiteSpace; pagePath: string; baseLength: number };

/**
 * Find the site space matching a URL.
 */
export function findSiteSpaceByUrl(
    siteStructure: SiteStructure,
    url: string
): SiteSpaceMatch | null {
    const siteSpaces = listAllSiteSpaces(siteStructure);

    let bestMatch: SiteSpaceMatch | null = null;

    for (const siteSpace of siteSpaces) {
        const publishedUrl = siteSpace.urls.published;
        if (!publishedUrl) continue;

        const pagePath = extractPagePath(url, publishedUrl);
        if (pagePath !== undefined) {
            const baseLength = publishedUrl.length;
            if (!bestMatch || baseLength > bestMatch.baseLength) {
                bestMatch = { siteSpace, pagePath, baseLength };
            }
        }
    }

    return bestMatch;
}

/**
 * Find a site space by its spaceId in a site structure.
 */
export function findSiteSpaceBy(
    siteStructure: SiteStructure,
    predicate: (siteSpace: SiteSpace) => boolean
): {
    siteSpace: SiteSpace;
    siteSection: SiteSection | null;
    siteSectionGroup: SiteSectionGroup | null;
    siteSectionGroups: SiteSectionGroup[];
} | null {
    if (siteStructure.type === 'siteSpaces') {
        const siteSpace = siteStructure.structure.find(predicate) ?? null;
        if (siteSpace) {
            return {
                siteSpace,
                siteSection: null,
                siteSectionGroup: null,
                siteSectionGroups: [],
            };
        }

        return null;
    }

    for (const sectionOrGroup of siteStructure.structure) {
        switch (sectionOrGroup.object) {
            case 'site-section': {
                const siteSpace = findSiteSpaceByIdInSiteSpaces(
                    sectionOrGroup.siteSpaces,
                    predicate
                );
                if (siteSpace) {
                    return {
                        siteSpace,
                        siteSection: sectionOrGroup,
                        siteSectionGroup: null,
                        siteSectionGroups: [],
                    };
                }
                break;
            }
            case 'site-section-group': {
                const found = findSiteSpaceByIdInGroupChildren(
                    sectionOrGroup.children,
                    predicate,
                    sectionOrGroup
                );
                if (found) {
                    return found;
                }
                break;
            }
            case 'site-external-link':
                break;
            default:
                return assertNever(sectionOrGroup, 'Unknown site structure node object type');
        }
    }

    return null;
}

/**
 * Get the URL to navigate to for a section.
 * When the site is not published yet, `urls.published` is not available.
 * To ensure navigation works in preview, we compute a relative URL from the siteSection path.
 */
export function getSectionURL(context: GitBookSiteContext, section: SiteSection) {
    const { linker } = context;
    return section.urls.published
        ? linker.toLinkForContent(section.urls.published)
        : linker.toPathInSite(section.path);
}

/**
 * Get the URL to navigate to for a site space.
 * When the site is not published yet, `urls.published` is not available.
 * To ensure navigation works in preview, we compute a relative URL from the siteSpace path.
 */
export function getSiteSpaceURL(context: GitBookSiteContext, siteSpace: SiteSpace) {
    const { linker } = context;
    if (siteSpace.urls.published) {
        return linker.toLinkForContent(siteSpace.urls.published);
    }

    return linker.toPathInSite(getFallbackSiteSpacePath(context, siteSpace));
}

/**
 * Get the path of a site space in the current site.
 */
export function getFallbackSiteSpacePath(context: GitBookSiteContext, siteSpace: SiteSpace) {
    const found = findSiteSpaceBy(context.structure, (entry) => entry.id === siteSpace.id);
    // don't include the path for the default site space
    const siteSpacePath = siteSpace.default ? '' : siteSpace.path;

    // The section path is only dropped for the default variant of the default section:
    // its other variants are still published under the section path.
    if (found?.siteSection && (!found.siteSection.default || !siteSpace.default)) {
        return joinPath(found.siteSection.path, siteSpacePath);
    }

    return siteSpacePath;
}

function findSiteSpaceByIdInGroupChildren(
    children: SiteStructureNode[],
    predicate: (siteSpace: SiteSpace) => boolean,
    parentGroup: SiteSectionGroup,
    rootGroup: SiteSectionGroup = parentGroup,
    sectionGroups: SiteSectionGroup[] = [parentGroup]
): {
    siteSpace: SiteSpace;
    siteSection: SiteSection;
    siteSectionGroup: SiteSectionGroup;
    siteSectionGroups: SiteSectionGroup[];
} | null {
    for (const child of children) {
        switch (child.object) {
            case 'site-section': {
                const siteSpace = child.siteSpaces.find(predicate) ?? null;
                if (siteSpace) {
                    return {
                        siteSpace,
                        siteSection: child,
                        siteSectionGroup: parentGroup,
                        siteSectionGroups: sectionGroups,
                    };
                }
                break;
            }
            case 'site-section-group': {
                const found = findSiteSpaceByIdInGroupChildren(
                    child.children,
                    predicate,
                    child,
                    rootGroup,
                    [...sectionGroups, child]
                );
                if (found) {
                    return found;
                }
                break;
            }
            case 'site-external-link':
                break;
            default:
                return assertNever(child, 'Unknown site structure node object type');
        }
    }

    return null;
}

function findSiteSpaceByIdInSiteSpaces(
    siteSpaces: SiteSpace[],
    predicate: (siteSpace: SiteSpace) => boolean
): SiteSpace | null {
    return siteSpaces.find(predicate) ?? null;
}

/**
 * Get the localized title for a site entity (SiteSection, SiteSectionGroup, or SiteSpace).
 */
export function getLocalizedTitle(
    entity: { title: string; localizedTitle?: LocalizedString },
    currentLanguage: TranslationLanguage | undefined
): string {
    return getLocalizedField(entity.localizedTitle, currentLanguage) ?? entity.title;
}

/**
 * A string concatenation of the site structure (sections and variants) titles for the
 * current context, as shown in the site's navigation. Returns an empty string when the
 * current space is the default section and variant (i.e. it has no distinguishing label).
 */
export function getSiteStructureTitle(context: GitBookSiteContext): string {
    const { visibleSections: sections, siteSpace, visibleSiteSpaces: siteSpaces } = context;
    const currentLanguage = context.locale;

    const title = [];
    if (
        sections &&
        sections.current.default === false && // Only if the current section is not the default one
        sections.list.filter((section) => section.object === 'site-section').length > 1 // Only if there are multiple sections
    ) {
        title.push(getLocalizedTitle(sections.current, currentLanguage));
    }
    if (
        siteSpaces.length > 1 && // Only if there are multiple variants
        siteSpace.default === false && // Only if the variant is not the default one
        siteSpaces.filter((space) => space.space.language === siteSpace.space.language).length > 1 // Only if there are multiple variants *for the current language*. This filters out spaces that are "just" translations of each other, not versions.
    ) {
        title.push(getLocalizedTitle(siteSpace, siteSpace.space.language));
    }
    return title.join(' ');
}

/**
 * Get the localized description for a site entity.
 */
export function getLocalizedDescription(
    entity: { description?: string; localizedDescription?: LocalizedString },
    currentLanguage: TranslationLanguage | undefined
): string | undefined {
    return getLocalizedField(entity.localizedDescription, currentLanguage) ?? entity.description;
}

/**
 * Get the description of the site, in the language of the current site space.
 */
export function getSiteDescription(context: GitBookSiteContext): string | undefined {
    return getLocalizedDescription(context.customization, context.locale);
}

/**
 * Get the AI assistant's suggested questions, in the language of the current site space.
 * A language with its own list replaces the default one. An empty list means no questions,
 * while `undefined` means none are configured and built-in ones can be shown.
 */
export function getLocalizedSuggestions(
    ai: SiteCustomizationSettings['ai'],
    currentLanguage: TranslationLanguage | undefined
): string[] | undefined {
    if (currentLanguage) {
        // @ts-expect-error -- `localizedSuggestions` isn't in the pinned @gitbook/api yet; remove when bumping it.
        const localized: string[] | undefined = ai.localizedSuggestions?.[currentLanguage];
        if (localized) {
            return localized;
        }
    }
    return ai.suggestions?.length ? ai.suggestions : undefined;
}

/**
 * Get the localized message for an entity with a message/localizedMessage pair.
 */
export function getLocalizedMessage(
    entity: { message: string; localizedMessage?: LocalizedString },
    currentLanguage: TranslationLanguage | undefined
): string {
    return getLocalizedField(entity.localizedMessage, currentLanguage) ?? entity.message;
}

/**
 * Get a localized field value for the given language.
 */
function getLocalizedField(
    localizedField: LocalizedString | undefined,
    currentLanguage: TranslationLanguage | undefined
): string | undefined {
    if (localizedField && currentLanguage && localizedField[currentLanguage]) {
        return localizedField[currentLanguage];
    }
    return undefined;
}
