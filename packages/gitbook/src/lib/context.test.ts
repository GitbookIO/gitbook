import { describe, expect, it } from 'bun:test';

import type { SiteExternalLink, SiteSection, SiteSectionGroup } from '@gitbook/api';

import {
    type SiteURLData,
    filterSectionsAndGroupsWithHiddenSiteSpaces,
    getBaseContext,
} from './context';

function makeExternalLink(id: string): SiteExternalLink {
    return {
        object: 'site-external-link',
        id,
        title: 'GitBook',
        draft: false,
        url: 'https://www.gitbook.com',
    };
}

describe('filterSectionsAndGroupsWithHiddenSiteSpaces', () => {
    it('retains groups containing only external links', () => {
        const link = makeExternalLink('external');
        const group = {
            object: 'site-section-group',
            id: 'resources',
            children: [link],
        } as SiteSectionGroup;

        expect(filterSectionsAndGroupsWithHiddenSiteSpaces([group])).toEqual([group]);
    });

    it('filters hidden sections without mistaking links for sections', () => {
        const hiddenSection = {
            object: 'site-section',
            id: 'hidden',
            siteSpaces: [{ hidden: true }],
        } as SiteSection;
        const link = makeExternalLink('external');

        expect(filterSectionsAndGroupsWithHiddenSiteSpaces([hiddenSection, link])).toEqual([link]);
    });
});

describe('getBaseContext', () => {
    it('throws when siteURLData.apiToken is missing', async () => {
        const siteURLData = {
            organization: 'org_1',
            site: 'site_1',
            siteSpace: 'space_1',
            space: 'space_1',
            siteBasePath: '/',
            basePath: '/',
            imagesContextId: 'img_1',
            apiToken: '',
        } as unknown as SiteURLData;

        await expect(
            getBaseContext({
                siteURL: 'https://docs.example.com/',
                siteURLData,
                urlMode: 'url-host',
            })
        ).rejects.toThrow('Missing site API token');
    });
});
