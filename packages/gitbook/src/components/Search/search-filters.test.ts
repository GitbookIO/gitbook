import { describe, expect, it } from 'bun:test';

import {
    NO_SEARCH_FILTERS,
    type SearchFilters,
    getSearchFilterAvailability,
    getSearchFilterSiteSpaceIds,
    getSearchLanguages,
    getSearchVersionOptions,
    isSearchSectionItemChecked,
    normalizeSearchFilters,
    toggleSearchSection,
    toggleSearchVersion,
} from './search-filters';
import type { SearchSection, SearchSectionItem, SearchVariant } from './search-props';

function variant(id: string, language: string, rest: Partial<SearchVariant> = {}): SearchVariant {
    return { id, title: id, language, default: false, ...rest };
}

function filters(value: Partial<SearchFilters>): SearchFilters {
    return { ...NO_SEARCH_FILTERS, ...value };
}

// The section being read: two English versions, and the latest one in French.
const docs: SearchSection = {
    id: 'docs',
    object: 'site-section',
    title: 'Docs',
    siteSpaceIds: ['en-v2'],
    variants: [
        variant('en-v2', 'en', { title: 'v2', default: true }),
        variant('en-v1', 'en', { title: 'v1' }),
        variant('fr-v2', 'fr', { title: 'v2' }),
    ],
};
// One variant per language.
const api: SearchSection = {
    id: 'api',
    object: 'site-section',
    title: 'API',
    siteSpaceIds: ['api-en'],
    variants: [variant('api-en', 'en'), variant('api-fr', 'fr')],
};
// Only in English.
const guides: SearchSection = {
    id: 'guides',
    object: 'site-section',
    title: 'Guides',
    siteSpaceIds: ['guides-en'],
    variants: [variant('guides-en', 'en')],
};
const group: SearchSectionItem = {
    id: 'group',
    object: 'site-section-group',
    title: 'Group',
    children: [api, guides],
};
const site: SearchSectionItem[] = [docs, group];
const [v2, v1] = getSearchVersionOptions(docs.variants ?? []);

describe('getSearchVersionOptions', () => {
    it('lists the versions of a language with several, in every language', () => {
        expect(getSearchVersionOptions(docs.variants ?? [])).toEqual([
            { title: 'v2', variants: [docs.variants?.[0], docs.variants?.[2]] as SearchVariant[] },
            { title: 'v1', variants: [docs.variants?.[1]] as SearchVariant[] },
        ]);
    });

    it('lists none for a section with one variant per language', () => {
        expect(getSearchVersionOptions(api.variants ?? [])).toEqual([]);
    });
});

describe('getSearchFilterSiteSpaceIds', () => {
    const searched = (value: Partial<SearchFilters>) =>
        getSearchFilterSiteSpaceIds({ filters: filters(value), sections: site });

    it('leaves the default scope with nothing checked', () => {
        expect(searched({})).toBeUndefined();
    });

    it('searches the sections checked as by default', () => {
        expect(searched({ sections: ['docs', 'guides'] })).toEqual(['en-v2', 'guides-en']);
    });

    it('searches only the languages checked, leaving out sections not in them', () => {
        expect(searched({ langs: ['fr'] })).toEqual(['fr-v2', 'api-fr']);
        expect(searched({ sections: ['guides'], langs: ['fr'] })).toEqual([]);
    });

    it('searches the versions checked, in the languages checked', () => {
        expect(searched({ variants: ['en-v1'] })).toEqual(['en-v1']);
        expect(searched({ variants: ['en-v2', 'fr-v2'], langs: ['fr'] })).toEqual(['fr-v2']);
        expect(searched({ sections: ['api'], variants: ['en-v1'] })).toEqual(['en-v1', 'api-en']);
    });
});

describe('getSearchFilterAvailability', () => {
    const availability = (value: Partial<SearchFilters>) =>
        getSearchFilterAvailability({ filters: filters(value), sections: site });

    it('disables sections and versions outside the languages checked', () => {
        const inFrench = availability({ langs: ['fr'] });
        expect(inFrench.section(docs)).toBe(true);
        expect(inFrench.section(guides)).toBe(false);
        expect(inFrench.section(group)).toBe(true);
        expect(v2 && inFrench.version(v2)).toBe(true);
        expect(v1 && inFrench.version(v1)).toBe(false);
    });

    it('disables languages the sections and versions checked are not in', () => {
        expect(availability({ sections: ['guides'] }).language('fr')).toBe(false);
        expect(availability({ variants: ['en-v1'] }).language('fr')).toBe(false);
        expect(availability({ variants: ['en-v2', 'fr-v2'] }).language('fr')).toBe(true);
    });

    it('keeps what is checked enabled', () => {
        const conflicting = availability({ sections: ['guides'], langs: ['fr'] });
        expect(conflicting.section(guides)).toBe(true);
        expect(conflicting.language('fr')).toBe(true);
    });
});

describe('toggleSearchSection', () => {
    it("checks a group's sections in the languages checked", () => {
        expect(
            toggleSearchSection({ filters: filters({ langs: ['fr'] }), item: group, checked: true })
                .sections
        ).toEqual(['api']);
    });

    it('unchecks a section with its versions', () => {
        const checked = toggleSearchVersion({
            filters: filters({ sections: ['docs'] }),
            option: v1 ?? { title: '', variants: [] },
            checked: true,
        });
        expect(checked.variants).toEqual(['en-v1']);
        expect(toggleSearchSection({ filters: checked, item: docs, checked: false })).toEqual(
            NO_SEARCH_FILTERS
        );
    });
});

describe('isSearchSectionItemChecked', () => {
    it('counts a version checked, and a partly checked group as mixed', () => {
        expect(
            isSearchSectionItemChecked({ item: docs, filters: filters({ variants: ['en-v1'] }) })
        ).toBe(true);
        expect(
            isSearchSectionItemChecked({ item: group, filters: filters({ sections: ['api'] }) })
        ).toBe('mixed');
        expect(isSearchSectionItemChecked({ item: group, filters: NO_SEARCH_FILTERS })).toBe(false);
    });
});

describe('normalizeSearchFilters', () => {
    const dropped = (value: Partial<SearchFilters>) =>
        normalizeSearchFilters({ filters: filters(value), sections: site });

    it('drops sections, versions and languages the site does not have', () => {
        expect(dropped({ sections: ['docs', 'gone'], variants: ['old'], langs: ['xx'] })).toEqual(
            filters({ sections: ['docs'] })
        );
    });

    it('keeps the languages while something is searched', () => {
        expect(dropped({ sections: ['docs', 'guides'], langs: ['fr'] }).langs).toEqual(['fr']);
    });

    it('drops the languages the sections and versions left checked are not in', () => {
        expect(dropped({ sections: ['guides'], langs: ['fr'] })).toEqual(
            filters({ sections: ['guides'] })
        );
        expect(dropped({ variants: ['en-v1'], langs: ['fr'] }).langs).toEqual([]);
    });
});

describe('getSearchLanguages', () => {
    it("lists the site's languages, titled after a section with one variant per language", () => {
        expect(getSearchLanguages(site)).toEqual([
            { lang: 'en', title: 'api-en' },
            { lang: 'fr', title: 'api-fr' },
        ]);
    });

    it('lists none for a site in one language', () => {
        expect(getSearchLanguages([guides])).toEqual([]);
    });
});
