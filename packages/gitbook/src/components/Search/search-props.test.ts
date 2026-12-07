import { describe, expect, it } from 'bun:test';

import {
    findSearchSection,
    findSearchSectionItem,
    getSearchSectionItemSiteSpaceIds,
    type SearchSectionItem,
} from './search-props';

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
