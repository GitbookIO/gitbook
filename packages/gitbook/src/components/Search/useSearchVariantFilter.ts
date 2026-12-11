'use client';

import type { SearchSectionItem } from './search-props';
import {
    findVariantInLanguage,
    getSearchItemLanguages,
    getSearchLanguagePick,
    getSearchLanguages,
    getSearchVariantFilter,
    type SearchVariantPick,
} from './search-variants';
import {
    type SearchScopeControlProps,
    type SearchScopeSelection,
    useSetSearchScope,
} from './SearchScopeControl';
import { useSearchState } from './useSearch';
import { languages } from '@/intl/translations';

/**
 * The site's languages and the variants of the section the full-screen search covers, and how to
 * pick one. The languages stay listed whatever is searched, those it isn't in disabled. Null when
 * there is nothing to pick.
 */
export function useSearchVariantFilter(
    scope: SearchScopeControlProps,
    selection: SearchScopeSelection
) {
    const state = useSearchState();
    const setSearchScope = useSetSearchScope();

    const siteLanguages = getSearchLanguages({
        sections: scope.sections,
        variants: scope.variants,
    });
    const pageLanguage =
        scope.variants.find((variant) => variant.id === scope.siteSpaceId)?.language ??
        siteLanguages[0]?.lang ??
        'en';
    const acrossSections = scope.withSections && selection.searchesAllSections;
    // A section, or a section group: none while it searches every section.
    const item: SearchSectionItem | undefined = acrossSections
        ? undefined
        : selection.selectedSection;

    const sectionFilter = getSearchVariantFilter({
        state,
        siteSpaceId: scope.siteSpaceId,
        section: scope.section,
        sections: scope.sections,
        variants: scope.variants,
    });
    // Readers on an older version see it even across sections, and can narrow the search to it.
    const filter = acrossSections && !scope.onNonDefaultVersion ? null : sectionFilter;

    const available = filter
        ? new Set(filter.variants.map((variant) => variant.language))
        : item
          ? getSearchItemLanguages(item)
          : null;
    const wanted = filter
        ? filter.language
        : item?.object === 'site-section'
          ? (item.variants?.[0]?.language ?? pageLanguage)
          : (state?.lang ?? pageLanguage);
    const language = available && !available.has(wanted) ? ([...available][0] ?? wanted) : wanted;
    // Kept while searching a section that isn't in it, for the next section or all of them.
    const carriedLanguage = state?.lang ?? language;

    const variantsInLanguage = filter
        ? filter.variants.filter((variant) => variant.language === filter.language)
        : [];
    if (siteLanguages.length === 0 && variantsInLanguage.length < 2) {
        return null;
    }

    const pickVariant = (variantId: string) => {
        if (!filter) {
            return;
        }
        if (filter.sectionId !== null) {
            setSearchScope('extended', filter.sectionId, { variant: variantId });
        } else if (variantId === scope.siteSpaceId) {
            setSearchScope(selection.currentVariantScope, null);
        } else {
            setSearchScope('current', null, { variant: variantId });
        }
    };

    return {
        language,
        /** The variant searched, or null for every variant in `language`. */
        variantId: filter?.variantId ?? null,
        /** The site's languages, when it has more than one, labelled like the page's language picker. */
        languages: siteLanguages.map(({ lang, title }) => ({
            lang,
            label: title ?? languages[lang as keyof typeof languages]?.language ?? lang,
            disabled: available ? !available.has(lang) : false,
        })),
        /** The section's variants in the language picked, when it has more than one. */
        variantsInLanguage: variantsInLanguage.length > 1 ? variantsInLanguage : [],
        pickVariant,
        pickAllVariants: () => {
            if (filter) {
                setSearchScope('extended', filter.sectionId, { lang: filter.language });
            }
        },
        pickLanguage: (lang: string) => {
            if (filter) {
                const variant =
                    filter.variantId === null ? undefined : findVariantInLanguage(filter, lang);
                if (variant) {
                    pickVariant(variant.id);
                } else {
                    setSearchScope('extended', filter.sectionId, { lang });
                }
                return;
            }
            if (item?.object === 'site-section') {
                return;
            }
            const pick = lang === pageLanguage ? {} : { lang };
            if (item) {
                setSearchScope('extended', item.id, pick);
            } else {
                setSearchScope('default', null, pick);
            }
        },
        /** What to pick with another section, a group or all of them (null), to stay in the language picked. */
        pickFor: (target: SearchSectionItem | null): SearchVariantPick => {
            if (carriedLanguage === pageLanguage) {
                return {};
            }
            if (!target) {
                return { lang: carriedLanguage };
            }
            const pick = getSearchLanguagePick(target, carriedLanguage);
            return pick.variant || pick.lang ? pick : { lang: carriedLanguage };
        },
    };
}
