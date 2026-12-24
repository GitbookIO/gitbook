import { describe, expect, it } from 'bun:test';

import type { SiteSpace } from '@gitbook/api';

import {
    findSearchSection,
    findSearchSectionItem,
    getSearchSectionItemSiteSpaceIds,
    getSectionSearchSiteSpaces,
    type SearchSectionItem,
} from './search-props';
import { isOnNonDefaultVersion } from '@/lib/sites';

function siteSpace(
    path: string,
    { language, ...rest }: Partial<SiteSpace> & { language?: string } = {}
) {
    return { id: path, path, default: false, space: { language }, ...rest } as SiteSpace;
}

const sections: SearchSectionItem[] = [
    {
        id: 'guides',
        object: 'site-section-group',
        title: 'Guides',
        children: [
            {
                id: 'getting-started',
                object: 'site-section',
                title: 'Getting started',
                siteSpaceIds: ['getting-started-v1'],
            },
            {
                id: 'advanced',
                object: 'site-section-group',
                title: 'Advanced',
                children: [
                    {
                        id: 'api',
                        object: 'site-section',
                        title: 'API',
                        siteSpaceIds: ['api-v1', 'api-v2'],
                    },
                ],
            },
        ],
    },
];

describe('findSearchSection', () => {
    it('finds sections nested in groups', () => {
        expect(findSearchSection(sections, 'getting-started')).toEqual({
            id: 'getting-started',
            object: 'site-section',
            title: 'Getting started',
            siteSpaceIds: ['getting-started-v1'],
        });
    });

    it('returns undefined for an unknown section', () => {
        expect(findSearchSection(sections, 'api-reference')).toBeUndefined();
    });

    it('does not return section groups', () => {
        expect(findSearchSection(sections, 'guides')).toBeUndefined();
    });
});

describe('findSearchSectionItem', () => {
    it('finds section groups at any depth', () => {
        expect(findSearchSectionItem(sections, 'guides')?.title).toBe('Guides');
        expect(findSearchSectionItem(sections, 'advanced')?.title).toBe('Advanced');
        expect(findSearchSectionItem(sections, 'api')?.title).toBe('API');
    });
});

describe('getSearchSectionItemSiteSpaceIds', () => {
    it('returns the site spaces of a section', () => {
        expect(getSearchSectionItemSiteSpaceIds(findSearchSectionItem(sections, 'api')!)).toEqual([
            'api-v1',
            'api-v2',
        ]);
    });

    it('returns the site spaces of every section in a group, including nested groups', () => {
        expect(
            getSearchSectionItemSiteSpaceIds(findSearchSectionItem(sections, 'guides')!)
        ).toEqual(['getting-started-v1', 'api-v1', 'api-v2']);
    });
});

describe('getSectionSearchSiteSpaces', () => {
    const v3 = siteSpace('v3', { default: true });
    const v4 = siteSpace('v4');

    it('returns the variant with the same path as the current one alone', () => {
        expect(getSectionSearchSiteSpaces([v3, v4], siteSpace('v4', { id: 'docs-v4' }))).toEqual([
            v4,
        ]);
    });

    it('returns every variant without one with the same path', () => {
        const releaseNotes = siteSpace('release-notes');
        expect(getSectionSearchSiteSpaces([v3, releaseNotes], siteSpace('v4'))).toEqual([
            v3,
            releaseNotes,
        ]);
    });

    it('only considers the variants in the current language', () => {
        const enV4 = siteSpace('v4', { language: 'en' });
        const frV3 = siteSpace('v3', { language: 'fr' });
        const frV4 = siteSpace('v4', { language: 'fr' });

        expect(
            getSectionSearchSiteSpaces([frV4, enV4], siteSpace('v4', { language: 'en' }))
        ).toEqual([enV4]);
        expect(
            getSectionSearchSiteSpaces([enV4, frV3, frV4], siteSpace('v5', { language: 'fr' }))
        ).toEqual([frV3, frV4]);
    });

    it("falls back to the default's language when the section lacks the current one", () => {
        const enV4 = siteSpace('v4', { language: 'en' });
        const frV3 = siteSpace('v3', { default: true, language: 'fr' });
        const frV4 = siteSpace('v4', { language: 'fr' });

        expect(
            getSectionSearchSiteSpaces([enV4, frV3, frV4], siteSpace('v4', { language: 'de' }))
        ).toEqual([frV4]);
    });
});

describe('isOnNonDefaultVersion', () => {
    const v4 = siteSpace('v4', { default: true, language: 'en' });
    const v3 = siteSpace('v3', { language: 'en' });

    it('is true on a variant other than the default in the same language', () => {
        expect(isOnNonDefaultVersion(v3, [v4, v3])).toBe(true);
    });

    it('is false on the default variant', () => {
        expect(isOnNonDefaultVersion(v4, [v4, v3])).toBe(false);
    });

    it('treats a variant without a language as English', () => {
        expect(isOnNonDefaultVersion(siteSpace('v2'), [v4])).toBe(true);
    });

    it('is false on a translation without other versions', () => {
        const fr = siteSpace('fr', { language: 'fr' });
        expect(isOnNonDefaultVersion(fr, [v4, fr])).toBe(false);
    });
});
