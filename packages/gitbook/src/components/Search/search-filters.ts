import type { SearchSection, SearchSectionItem, SearchVariant } from './search-props';

/** What the full-screen search's filters check. With nothing checked, it searches as by default. */
export interface SearchFilters {
    /** Sections checked. A section with a version checked counts as checked too. */
    sections: string[];
    /** Variants of the versions checked, in every language. */
    variants: string[];
    langs: string[];
}

/** A version listed under a section: its variants with one title, in every language. */
export interface SearchVersionOption {
    title: string;
    variants: SearchVariant[];
}

export const NO_SEARCH_FILTERS: SearchFilters = { sections: [], variants: [], langs: [] };

/** The sections the filters cover: the site's, or the one being read on a site without sections. */
export function getSearchFilterSections(input: {
    sections: SearchSectionItem[];
    siteSpaceId: string;
    /** Variants of the section being read. */
    variants: SearchVariant[];
}): SearchSectionItem[] {
    const { sections, siteSpaceId, variants } = input;
    if (sections.length > 0) {
        return sections;
    }
    return [
        {
            id: siteSpaceId,
            object: 'site-section',
            title: '',
            siteSpaceIds: [siteSpaceId],
            variants,
        },
    ];
}

export function hasSearchFilters(filters: SearchFilters): boolean {
    return filters.sections.length > 0 || filters.variants.length > 0 || filters.langs.length > 0;
}

/** Versions under a section: none with one variant per language, which the languages filter covers. */
export function getSearchVersionOptions(variants: SearchVariant[]): SearchVersionOption[] {
    const languageCounts = new Map<string, number>();
    for (const variant of variants) {
        languageCounts.set(variant.language, (languageCounts.get(variant.language) ?? 0) + 1);
    }
    const titles = new Set(
        variants
            .filter((variant) => (languageCounts.get(variant.language) ?? 0) > 1)
            .map((variant) => variant.title)
    );

    return [...titles].map((title) => ({
        title,
        variants: variants.filter((variant) => variant.title === title),
    }));
}

/** Site spaces the filters search; undefined with nothing checked, so the default scope applies. */
export function getSearchFilterSiteSpaceIds(input: {
    filters: SearchFilters;
    sections: SearchSectionItem[];
}): string[] | undefined {
    const { filters, sections } = input;
    if (!hasSearchFilters(filters)) {
        return undefined;
    }

    const ids = getSearchedSections({ filters, sections }).flatMap((section) => {
        const variants = section.variants ?? [];
        const checked = variants.filter((variant) => filters.variants.includes(variant.id));
        if (checked.length === 0 && filters.langs.length === 0) {
            return section.siteSpaceIds;
        }
        const candidates =
            checked.length > 0
                ? checked
                : filters.langs.flatMap((lang) => findSectionVariantInLanguage({ section, lang }));
        return candidates
            .filter((variant) => isInLanguages({ variant, langs: filters.langs }))
            .map((variant) => variant.id);
    });

    return [...new Set(ids)];
}

/** Values that would still search something with the others checked; checked ones stay enabled. */
export function getSearchFilterAvailability(input: {
    filters: SearchFilters;
    sections: SearchSectionItem[];
}) {
    const { filters, sections } = input;
    const languages = new Set(
        getSearchedSections({ filters, sections }).flatMap((section) => {
            const variants = section.variants ?? [];
            const checked = variants.filter((variant) => filters.variants.includes(variant.id));
            return (checked.length > 0 ? checked : variants).map((variant) => variant.language);
        })
    );

    return {
        language: (lang: string) => filters.langs.includes(lang) || languages.has(lang),
        section: (item: SearchSectionItem) =>
            isSearchSectionItemChecked({ item, filters }) !== false ||
            flattenSearchSections([item]).some((section) =>
                isSectionInLanguages({ section, langs: filters.langs })
            ),
        version: (option: SearchVersionOption) =>
            isSearchVersionChecked({ option, filters }) ||
            option.variants.some((variant) => isInLanguages({ variant, langs: filters.langs })),
    };
}

/** A section counts as checked through its versions too; a partly checked group is `'mixed'`. */
export function isSearchSectionItemChecked(input: {
    item: SearchSectionItem;
    filters: SearchFilters;
}): boolean | 'mixed' {
    const { item, filters } = input;
    const checked = flattenSearchSections([item]).map(
        (section) =>
            filters.sections.includes(section.id) ||
            (section.variants ?? []).some((variant) => filters.variants.includes(variant.id))
    );
    if (checked.every(Boolean)) {
        return checked.length > 0;
    }
    return checked.some(Boolean) ? 'mixed' : false;
}

export function isSearchVersionChecked(input: {
    option: SearchVersionOption;
    filters: SearchFilters;
}): boolean {
    const { option, filters } = input;
    return option.variants.some((variant) => filters.variants.includes(variant.id));
}

/** Checking a group skips its sections outside the languages checked; unchecking drops versions. */
export function toggleSearchSection(input: {
    filters: SearchFilters;
    item: SearchSectionItem;
    checked: boolean;
}): SearchFilters {
    const { filters, item, checked } = input;
    const sections = flattenSearchSections([item]);

    if (checked) {
        const added = sections
            .filter((section) => isSectionInLanguages({ section, langs: filters.langs }))
            .map((section) => section.id);
        return { ...filters, sections: union(filters.sections, added) };
    }

    const sectionIds = new Set(sections.map((section) => section.id));
    const variantIds = new Set(
        sections.flatMap((section) => (section.variants ?? []).map((variant) => variant.id))
    );
    return {
        ...filters,
        sections: filters.sections.filter((id) => !sectionIds.has(id)),
        variants: filters.variants.filter((id) => !variantIds.has(id)),
    };
}

export function toggleSearchVersion(input: {
    filters: SearchFilters;
    option: SearchVersionOption;
    checked: boolean;
}): SearchFilters {
    const { filters, option, checked } = input;
    const ids = option.variants.map((variant) => variant.id);
    return {
        ...filters,
        variants: checked
            ? union(filters.variants, ids)
            : filters.variants.filter((id) => !ids.includes(id)),
    };
}

export function toggleSearchLanguage(input: {
    filters: SearchFilters;
    lang: string;
    checked: boolean;
}): SearchFilters {
    const { filters, lang, checked } = input;
    return {
        ...filters,
        langs: checked
            ? union(filters.langs, [lang])
            : filters.langs.filter((candidate) => candidate !== lang),
    };
}

/** Drop what the site doesn't have (stale links, saved filters), then languages that match nothing. */
export function normalizeSearchFilters(input: {
    filters: SearchFilters;
    sections: SearchSectionItem[];
}): SearchFilters {
    const { sections } = input;
    const all = flattenSearchSections(sections);
    const variants = all.flatMap((section) => section.variants ?? []);
    const filters: SearchFilters = {
        sections: input.filters.sections.filter((id) => all.some((section) => section.id === id)),
        variants: input.filters.variants.filter((id) =>
            variants.some((variant) => variant.id === id)
        ),
        langs: input.filters.langs.filter((lang) =>
            variants.some((variant) => variant.language === lang)
        ),
    };
    if (
        filters.langs.length === 0 ||
        getSearchFilterSiteSpaceIds({ filters, sections })?.length !== 0
    ) {
        return filters;
    }

    const availability = getSearchFilterAvailability({
        filters: { ...filters, langs: [] },
        sections,
    });
    return { ...filters, langs: filters.langs.filter((lang) => availability.language(lang)) };
}

/** Languages of the filtered sections, titled as the page's language picker does; empty below two. */
export function getSearchLanguages(
    sections: SearchSectionItem[]
): { lang: string; title: string | undefined }[] {
    const variantLists = flattenSearchSections(sections).map((section) => section.variants ?? []);

    const titles = new Map<string, string | undefined>();
    for (const variants of variantLists) {
        const sectionLanguages = new Set(variants.map((variant) => variant.language));
        const oneVariantPerLanguage =
            sectionLanguages.size > 1 && sectionLanguages.size === variants.length;
        for (const variant of variants) {
            if (!titles.get(variant.language)) {
                titles.set(variant.language, oneVariantPerLanguage ? variant.title : undefined);
            }
        }
    }
    if (titles.size < 2) {
        return [];
    }

    return [...titles].map(([lang, title]) => ({ lang, title }));
}

export function flattenSearchSections(items: SearchSectionItem[]): SearchSection[] {
    return items.flatMap((item) =>
        item.object === 'site-section-group' ? flattenSearchSections(item.children) : [item]
    );
}

/** The sections checked, or every section when none is. */
function getSearchedSections(input: {
    filters: SearchFilters;
    sections: SearchSectionItem[];
}): SearchSection[] {
    const { filters, sections } = input;
    const all = flattenSearchSections(sections);
    const checked = all.filter(
        (section) => isSearchSectionItemChecked({ item: section, filters }) === true
    );
    return checked.length > 0 ? checked : all;
}

/** A section's variant in a language, titled like its default one when it can be. */
function findSectionVariantInLanguage(input: {
    section: SearchSection;
    lang: string;
}): SearchVariant[] {
    const { section, lang } = input;
    const variants = section.variants ?? [];
    const searched = variants.find((candidate) => candidate.id === section.siteSpaceIds[0]);
    const inLanguage = variants.filter((candidate) => candidate.language === lang);
    const found =
        inLanguage.find((candidate) => searched && candidate.title === searched.title) ??
        inLanguage.find((candidate) => candidate.default) ??
        inLanguage[0];

    return found ? [found] : [];
}

function isSectionInLanguages(input: { section: SearchSection; langs: string[] }): boolean {
    const { section, langs } = input;
    return (
        langs.length === 0 ||
        (section.variants ?? []).some((variant) => isInLanguages({ variant, langs }))
    );
}

function isInLanguages(input: { variant: SearchVariant; langs: string[] }): boolean {
    const { variant, langs } = input;
    return langs.length === 0 || langs.includes(variant.language);
}

function union(values: string[], added: string[]): string[] {
    return [...new Set([...values, ...added])];
}
