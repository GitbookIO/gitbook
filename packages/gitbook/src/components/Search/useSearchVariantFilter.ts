'use client';

import { findVariantInLanguage, getSearchVariantFilter } from './search-variants';
import {
    type SearchScopeControlProps,
    type SearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { useSearchState } from './useSearch';
import { languages } from '@/intl/translations';

/**
 * The languages and variants of the section the full-screen search covers, and how to pick one.
 * Null when there is nothing to pick, or while it searches every section.
 */
export function useSearchVariantFilter(
    scope: SearchScopeControlProps,
    selection: SearchScopeSelection
) {
    const state = useSearchState();
    const setSearchScope = useSetSearchScope();

    const filter = getSearchVariantFilter({
        state,
        siteSpaceId: scope.siteSpaceId,
        section: scope.section,
        sections: scope.sections,
        variants: scope.variants,
    });
    // Readers on an older version see it even across sections, and can narrow the search to it.
    if (
        !filter ||
        (scope.withSections && selection.searchesAllSections && !scope.onNonDefaultVersion)
    ) {
        return null;
    }

    const pickVariant = (variantId: string) => {
        if (filter.sectionId !== null) {
            setSearchScope('extended', filter.sectionId, { variant: variantId });
        } else if (variantId === scope.siteSpaceId) {
            setSearchScope(selection.currentVariantScope, null);
        } else {
            setSearchScope('current', null, { variant: variantId });
        }
    };
    const pickAllVariants = () =>
        setSearchScope('extended', filter.sectionId, { lang: filter.language });

    const sectionLanguages = [...new Set(filter.variants.map((variant) => variant.language))];
    const variantsInLanguage = filter.variants.filter(
        (variant) => variant.language === filter.language
    );
    // Like the page's language picker: a language with one variant shows that variant's title.
    const oneVariantPerLanguage = sectionLanguages.length === filter.variants.length;

    return {
        ...filter,
        /** The section's languages, when it has more than one. */
        languages:
            sectionLanguages.length > 1
                ? sectionLanguages.map((lang) => ({
                      lang,
                      label:
                          (oneVariantPerLanguage
                              ? filter.variants.find((variant) => variant.language === lang)?.title
                              : undefined) ??
                          languages[lang as keyof typeof languages]?.language ??
                          lang,
                  }))
                : [],
        /** The section's variants in the language picked, when it has more than one. */
        variantsInLanguage: variantsInLanguage.length > 1 ? variantsInLanguage : [],
        pickVariant,
        pickAllVariants,
        pickLanguage: (lang: string) => {
            const variant =
                filter.variantId === null ? undefined : findVariantInLanguage(filter, lang);
            if (variant) {
                pickVariant(variant.id);
            } else {
                setSearchScope('extended', filter.sectionId, { lang });
            }
        },
    };
}
