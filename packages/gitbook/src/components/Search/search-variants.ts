import {
    findSearchSectionItem,
    type SearchSection,
    type SearchSectionItem,
    type SearchVariant,
} from './search-props';
import type { SearchState } from './useSearch';

/** The variants of the section a search covers, and which of them it searches. */
export interface SearchVariantFilter {
    variants: SearchVariant[];
    /** The section picked in the search, or null for the one being read. */
    sectionId: string | null;
    language: string;
    /** The variant searched, or null for every variant in `language`. */
    variantId: string | null;
    /** Variants picked in the filters, which override the scope; none while it applies. */
    siteSpaceIds?: string[];
}

/** A variant or a language picked in the filters, kept in the search's state. */
export type SearchVariantPick = Pick<SearchState, 'variant' | 'lang'>;

/**
 * The variants of the section the search covers: the one picked in the search, else the one
 * being read. Null for a section group, or a section with a single variant.
 */
export function getSearchVariantFilter(input: {
    state: Pick<SearchState, 'scope' | 'section' | 'variant' | 'lang'> | null;
    siteSpaceId: string;
    section: SearchSection | undefined;
    sections: SearchSectionItem[];
    variants: SearchVariant[];
}): SearchVariantFilter | null {
    const { state, siteSpaceId, section, sections } = input;
    const picked = state?.section ? findSearchSectionItem(sections, state.section) : undefined;
    if (picked?.object === 'site-section-group') {
        return null;
    }

    const other = picked && picked.id !== section?.id ? picked : undefined;
    const variants = other ? (other.variants ?? []) : input.variants;
    if (variants.length < 2) {
        return null;
    }
    const sectionId = other?.id ?? null;

    // Picks only come with a scope set by the filters, never with the default one.
    if (state && state.scope !== 'default') {
        const variant = state.variant
            ? variants.find((candidate) => candidate.id === state.variant)
            : undefined;
        if (variant) {
            return {
                variants,
                sectionId,
                language: variant.language,
                variantId: variant.id,
                siteSpaceIds: [variant.id],
            };
        }

        const inLanguage = variants.filter((candidate) => candidate.language === state.lang);
        if (state.lang && inLanguage.length > 0) {
            return {
                variants,
                sectionId,
                language: state.lang,
                variantId: null,
                siteSpaceIds: inLanguage.map((candidate) => candidate.id),
            };
        }
    }

    const searchedIds = other
        ? other.siteSpaceIds
        : state?.scope === 'extended'
          ? []
          : [siteSpaceId];
    const shown =
        variants.find((candidate) => candidate.id === (searchedIds[0] ?? siteSpaceId)) ??
        variants[0];
    if (!shown) {
        return null;
    }

    return {
        variants,
        sectionId,
        language: shown.language,
        variantId: searchedIds.length === 1 ? shown.id : null,
    };
}

/**
 * The variant to search when another language is picked: the one titled like the variant
 * searched, else the language's default, else its first.
 */
export function findVariantInLanguage(
    filter: SearchVariantFilter,
    language: string
): SearchVariant | undefined {
    const selected = filter.variants.find((candidate) => candidate.id === filter.variantId);
    const inLanguage = filter.variants.filter((candidate) => candidate.language === language);

    return (
        inLanguage.find((candidate) => selected && candidate.title === selected.title) ??
        inLanguage.find((candidate) => candidate.default) ??
        inLanguage[0]
    );
}
