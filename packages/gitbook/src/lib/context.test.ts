import { describe, expect, it, mock } from 'bun:test';

import type {
    SiteExternalLink,
    SiteSection,
    SiteSectionGroup,
    SiteSpace,
    Space,
} from '@gitbook/api';

import {
    type GitBookSiteContext,
    type GitBookBaseContext,
    type SiteURLData,
    fetchSiteContextForSiteSpace,
    fetchSpaceContextByIds,
    filterSectionsAndGroupsWithHiddenSiteSpaces,
    getBaseContext,
} from './context';
import { createDataFetcher } from './data';
import { createLinker } from './links';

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
    it('throws when siteURLData.apiToken is missing', () => {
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

        expect(() =>
            getBaseContext({
                siteURL: 'https://docs.example.com/',
                siteURLData,
                urlMode: 'url-host',
            })
        ).toThrow('Missing site API token');
    });
});

describe('fetchSiteContextForSiteSpace', () => {
    it('resolves the space live revision instead of using stale siteSpace.space.revision', async () => {
        const rootSpace = {
            object: 'site-space',
            id: 'ss-root',
            title: 'Root',
            path: 'root',
            default: true,
            hidden: false,
            space: { id: 'space-root', revision: 'root-rev', language: 'en' },
            urls: { published: 'https://docs.example.com/' },
        } as unknown as SiteSpace;
        const targetSpace = {
            object: 'site-space',
            id: 'ss-other',
            title: 'Other',
            path: 'other',
            default: false,
            hidden: false,
            space: { id: 'space-other', revision: 'stale-rev', language: 'en' },
            urls: { published: 'https://docs.example.com/other/' },
        } as unknown as SiteSpace;

        const getSpace = mock(async ({ spaceId }: { spaceId: string }) => ({
            data: { id: spaceId, organization: 'org_1', revision: 'fresh-rev', language: 'en' },
        }));
        const getRevision = mock(async ({ revisionId }: { revisionId: string }) => ({
            data: { id: revisionId, pages: [] },
        }));

        const linker = createLinker({
            host: 'docs.example.com',
            siteBasePath: '/',
            spaceBasePath: '/',
        });
        const baseContext = {
            structure: { type: 'siteSpaces', structure: [rootSpace, targetSpace] },
            siteSpace: rootSpace,
            siteSpaces: [rootSpace, targetSpace],
            sections: null,
            visibleSections: null,
            shareKey: undefined,
            linker,
            siteLinker: linker,
            dataFetcher: { getSpace, getRevision },
        } as unknown as GitBookSiteContext;

        const result = await fetchSiteContextForSiteSpace(baseContext, targetSpace);

        expect(getSpace).toHaveBeenCalledWith({
            spaceId: 'space-other',
            shareKey: undefined,
        });
        expect(getRevision).toHaveBeenCalledWith({
            spaceId: 'space-other',
            revisionId: 'fresh-rev',
        });
        expect(result.revisionId).toBe('fresh-rev');
    });
});

function fetchPreviewWithError(code: number) {
    const linker = createLinker({ siteBasePath: '/', spaceBasePath: '/' });
    const baseContext = {
        linker,
        siteLinker: linker,
        dataFetcher: {
            ...createDataFetcher(),
            // The preview fails before the renderer reads any other space fields.
            getSpace: async () => ({ data: { id: 'space-1', revision: 'live' } as Space }),
            getChangeRequest: async () => ({
                error: { code, message: 'Preview lookup failed' },
            }),
        },
    } satisfies GitBookBaseContext;

    return fetchSpaceContextByIds(baseContext, {
        space: 'space-1',
        shareKey: undefined,
        changeRequest: 'idnotfound',
        revision: undefined,
    });
}

describe('fetchSpaceContextByIds', () => {
    it.each([403, 404])(
        'returns not found when the change request lookup returns %i',
        async (code) => {
            await expect(fetchPreviewWithError(code)).rejects.toMatchObject({
                digest: 'NEXT_HTTP_ERROR_FALLBACK;404',
            });
        }
    );

    it('propagates unexpected change request errors', async () => {
        await expect(fetchPreviewWithError(503)).rejects.toMatchObject({ code: 503 });
    });

    it.each([
        { changeRequest: 'bad.id', revision: undefined },
        { changeRequest: undefined, revision: 'bad!id' },
    ])('returns not found for a malformed preview ID %o', async (preview) => {
        const getSpace = mock(async () => ({ data: {} }));
        const getChangeRequest = mock(async () => ({ data: {} }));
        const getRevision = mock(async () => ({ data: {} }));
        const baseContext = {
            dataFetcher: { getSpace, getChangeRequest, getRevision },
        } as unknown as GitBookBaseContext;

        await expect(
            fetchSpaceContextByIds(baseContext, {
                space: 'space-1',
                shareKey: undefined,
                ...preview,
            })
        ).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
        expect(getSpace).not.toHaveBeenCalled();
        expect(getChangeRequest).not.toHaveBeenCalled();
        expect(getRevision).not.toHaveBeenCalled();
    });
});
