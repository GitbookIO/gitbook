import { describe, expect, it } from 'bun:test';

import type { SearchSection, SearchSectionItem, SearchVariant } from './search-props';
import {
    findVariantInLanguage,
    getSearchLanguagePick,
    getSearchLanguageSiteSpaceIds,
    getSearchLanguages,
    getSearchVariantFilter,
} from './search-variants';

function variant(id: string, language: string, rest: Partial<SearchVariant> = {}): SearchVariant {
    return { id, title: id, language, default: false, ...rest };
}

// The section being read: two English versions and a French one.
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
const api: SearchSection = {
    id: 'api',
    object: 'site-section',
    title: 'API',
    siteSpaceIds: ['api-en'],
    variants: [variant('api-en', 'en'), variant('api-fr', 'fr')],
};
const sections: SearchSectionItem[] = [
    docs,
    { id: 'group', object: 'site-section-group', title: 'Group', children: [api] },
];

function filterFor(state: Parameters<typeof getSearchVariantFilter>[0]['state']) {
    return getSearchVariantFilter({
        state,
        siteSpaceId: 'en-v2',
        section: docs,
        sections,
        variants: docs.variants ?? [],
    });
}

describe('getSearchVariantFilter', () => {
    it('shows the variant being read, or every variant in its language, without overriding the scope', () => {
        expect(filterFor({ scope: 'current' })).toEqual({
            variants: docs.variants ?? [],
            sectionId: null,
            language: 'en',
            variantId: 'en-v2',
        });
        expect(filterFor({ scope: 'extended' })).toEqual({
            variants: docs.variants ?? [],
            sectionId: null,
            language: 'en',
            variantId: null,
        });
    });

    it('searches the variant or the language picked', () => {
        expect(filterFor({ scope: 'current', variant: 'en-v1' })).toMatchObject({
            language: 'en',
            variantId: 'en-v1',
            siteSpaceIds: ['en-v1'],
        });
        expect(filterFor({ scope: 'extended', lang: 'fr' })).toMatchObject({
            language: 'fr',
            variantId: null,
            siteSpaceIds: ['fr-v2'],
        });
    });

    it('ignores picks with the default scope, or outside the section searched', () => {
        expect(filterFor({ scope: 'default', variant: 'en-v1' })?.siteSpaceIds).toBeUndefined();
        expect(filterFor({ scope: 'current', variant: 'api-fr' })?.siteSpaceIds).toBeUndefined();
        expect(filterFor({ scope: 'extended', lang: 'de' })?.siteSpaceIds).toBeUndefined();
    });

    it('narrows a section picked in the search, but not a section group', () => {
        expect(filterFor({ scope: 'extended', section: 'api' })).toEqual({
            variants: api.variants ?? [],
            sectionId: 'api',
            language: 'en',
            variantId: 'api-en',
        });
        expect(
            filterFor({ scope: 'extended', section: 'api', variant: 'api-fr' })?.siteSpaceIds
        ).toEqual(['api-fr']);
        expect(filterFor({ scope: 'extended', section: 'group' })).toBeNull();
    });
});

describe('findVariantInLanguage', () => {
    it('keeps the version picked, else falls back to the default variant of the language', () => {
        const filter = filterFor({ scope: 'current', variant: 'fr-v2' });
        expect(filter && findVariantInLanguage(filter, 'en')?.id).toBe('en-v2');

        const withoutMatch = filterFor({ scope: 'current', variant: 'en-v1' });
        expect(withoutMatch && findVariantInLanguage(withoutMatch, 'fr')?.id).toBe('fr-v2');
    });
});

// A section only in English.
const guides: SearchSection = {
    id: 'guides',
    object: 'site-section',
    title: 'Guides',
    siteSpaceIds: ['guides-en'],
    variants: [variant('guides-en', 'en')],
};
const site: SearchSectionItem[] = [...sections, guides];
const apiGroup: SearchSectionItem = {
    id: 'group',
    object: 'site-section-group',
    title: 'Group',
    children: [api],
};

describe('getSearchLanguages', () => {
    it("lists the site's languages, titled after a section with one variant per language", () => {
        expect(getSearchLanguages({ sections: site, variants: [] })).toEqual([
            { lang: 'en', title: 'api-en' },
            { lang: 'fr', title: 'api-fr' },
        ]);
    });

    it('lists none for a site in one language', () => {
        expect(getSearchLanguages({ sections: [guides], variants: [] })).toEqual([]);
    });
});

describe('getSearchLanguageSiteSpaceIds', () => {
    it('searches each section in the language, and a section not translated in its own', () => {
        expect(getSearchLanguageSiteSpaceIds(site, 'fr')).toEqual(['fr-v2', 'api-fr', 'guides-en']);
        expect(getSearchLanguageSiteSpaceIds([apiGroup], 'fr')).toEqual(['api-fr']);
    });
});

describe('getSearchLanguagePick', () => {
    it("keeps the language: a section's variant in it, a group's language, nothing for a section without it", () => {
        expect(getSearchLanguagePick(api, 'fr')).toEqual({ variant: 'api-fr' });
        expect(getSearchLanguagePick(apiGroup, 'fr')).toEqual({ lang: 'fr' });
        expect(getSearchLanguagePick(guides, 'fr')).toEqual({});
    });
});
