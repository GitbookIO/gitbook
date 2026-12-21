import { afterAll, describe, expect, it, mock } from 'bun:test';

import {
    type Revision,
    type RevisionFile,
    type SiteSpace,
    type Space,
    SiteVisibility,
} from '@gitbook/api';

import type { GitBookAnyContext, GitBookSiteContext } from '@/lib/context';
import type { GitBookDataFetcher } from '@/lib/data';
import { createLinker } from '@/lib/links';

afterAll(() => mock.restore());

// The secret is read at module load, so it must be mocked before importing the module.
const realEnv = await import('@/lib/env');
const mockSecret = (secret: string | undefined) =>
    mock.module('@/lib/env', () => ({ ...realEnv, GITBOOK_FILE_PROXY_SECRET: secret }));
mockSecret('test-secret');

const { decryptFileProxyToken, encryptFileProxyToken, getFileProxyToken, getFileURL } =
    await import('./file-proxy');
const { resolveContentRef } = await import('./references');
const { fetchSiteContextForSiteSpace } = await import('./context');

const pdf: RevisionFile = {
    id: 'file-1',
    name: 'Q3 report (final).pdf',
    contentType: 'application/pdf',
    downloadURL: 'https://files.example.com/o/file-1?alt=media&token=secret',
    size: 1024,
};

function siteContext(visibility: SiteVisibility) {
    const linker = createLinker({
        host: 'docs.example.com',
        siteBasePath: '/',
        spaceBasePath: '/section/',
    });
    return {
        site: { id: 'site-1', visibility },
        siteSpace: { id: 'site-space-1' },
        space: { id: 'space-1' },
        revision: { id: 'rev-1' },
        revisionId: 'rev-1',
        linker,
        siteLinker: linker,
    } as unknown as GitBookAnyContext;
}

describe('getFileURL', () => {
    it.each([SiteVisibility.VisitorAuth, SiteVisibility.ShareLink])(
        'links to the site for files of a %s site',
        async (visibility) => {
            const url = await getFileURL(siteContext(visibility), pdf);

            expect(url).toStartWith('https://docs.example.com/section/~gitbook/file/');
            expect(url).toEndWith('/Q3-report-final-.pdf');
            expect(url).not.toContain('files.example.com');
            expect(url).not.toContain('secret');

            const token = getFileProxyToken(new URL(url).pathname.slice('/section'.length));
            expect(token).not.toBeNull();
            expect(await decryptFileProxyToken(token ?? '')).toEqual({
                siteId: 'site-1',
                siteSpaceId: 'site-space-1',
                spaceId: 'space-1',
                revisionId: 'rev-1',
                fileId: 'file-1',
            });
        }
    );

    it('links to the source revision of a space with computed content', async () => {
        const context = {
            ...siteContext(SiteVisibility.VisitorAuth),
            revision: { id: 'computed_rev-1_abc', type: 'computed', sourceRevision: 'rev-1' },
        } as unknown as GitBookAnyContext;

        const url = await getFileURL(context, pdf);
        const token = getFileProxyToken(new URL(url).pathname.slice('/section'.length));
        // The API reads no computed revision by its ID.
        expect(await decryptFileProxyToken(token ?? '')).toMatchObject({ revisionId: 'rev-1' });
    });

    it.each([SiteVisibility.Public, SiteVisibility.Unlisted])(
        'keeps the storage URL of files of a %s site',
        async (visibility) => {
            expect(await getFileURL(siteContext(visibility), pdf)).toBe(pdf.downloadURL);
        }
    );

    it('keeps the URL short whatever the file is named', async () => {
        const name = `${'報告書'.repeat(70)}.pdf`;
        const url = await getFileURL(siteContext(SiteVisibility.VisitorAuth), {
            ...pdf,
            name,
            downloadURL: `https://files.example.com/o/${encodeURIComponent(name)}?alt=media`,
        });
        expect(new URL(url).pathname.length).toBeLessThan(300);
    });

    it('never falls back to the storage URL without the secret', async () => {
        mockSecret(undefined);
        try {
            // A fresh module, as the keys are derived once.
            const freshModule = './file-proxy?without-secret';
            const withoutSecret: typeof import('./file-proxy') = await import(freshModule);
            await expect(
                withoutSecret.getFileURL(siteContext(SiteVisibility.VisitorAuth), pdf)
            ).rejects.toThrow('GITBOOK_FILE_PROXY_SECRET is required');
        } finally {
            mockSecret('test-secret');
        }
    });

    it('links under the site space it renders, once switched to another one', async () => {
        const siteSpace = (id: string, isDefault: boolean) =>
            ({
                id,
                path: id,
                default: isDefault,
                space: { id: `space-${id}`, revision: `rev-${id}` },
            }) as unknown as SiteSpace;
        const [first, second] = [siteSpace('first', true), siteSpace('second', false)];
        const linker = createLinker({
            host: 'docs.example.com',
            siteBasePath: '/',
            spaceBasePath: '/',
        });
        const context = await fetchSiteContextForSiteSpace(
            {
                ...siteContext(SiteVisibility.VisitorAuth),
                linker,
                siteLinker: linker,
                siteSpace: first,
                structure: { type: 'siteSpaces', structure: [first, second] },
                dataFetcher: {
                    getSpace: async () => ({
                        data: { id: 'space-second', revision: 'rev-second' },
                    }),
                    getRevision: async () => ({ data: { id: 'rev-second', pages: [], files: [] } }),
                },
            } as unknown as GitBookSiteContext,
            second
        );

        const url = await getFileURL(context, pdf);
        expect(url).toStartWith('https://docs.example.com/second/~gitbook/file/');
        const token = getFileProxyToken(new URL(url).pathname.slice('/second'.length));
        expect(await decryptFileProxyToken(token ?? '')).toMatchObject({
            siteSpaceId: 'second',
            spaceId: 'space-second',
        });
    });

    it('keeps the storage URL outside of a site', async () => {
        const context = { linker: siteContext(SiteVisibility.Public).linker };
        expect(await getFileURL(context as unknown as GitBookAnyContext, pdf)).toBe(
            pdf.downloadURL
        );
    });

    it('returns the same URL across renders', async () => {
        const context = siteContext(SiteVisibility.VisitorAuth);
        expect(await getFileURL(context, pdf)).toBe(await getFileURL(context, pdf));
    });

    it('never names the file with characters the URL normalization would change', async () => {
        const context = siteContext(SiteVisibility.VisitorAuth);
        for (const name of ['100%.pdf', 'a/b.pdf', '..', 'rapport été.pdf', '日本語']) {
            const url = await getFileURL(context, { ...pdf, name });
            const segment = url.split('/').pop() ?? '';
            expect(segment).toMatch(/^[\w-][\w.-]*$/);
        }
    });
});

describe('decryptFileProxyToken', () => {
    const target = {
        siteId: 'site-1',
        siteSpaceId: 'site-space-1',
        spaceId: 'space-1',
        revisionId: 'rev-1',
        fileId: 'file-1',
    };

    it('rejects a tampered token', async () => {
        const token = await encryptFileProxyToken(target);
        // The last character can carry only padding bits, so tamper one in the middle.
        const index = Math.floor(token.length / 2);
        const char = token[index] === 'A' ? 'B' : 'A';
        const tampered = `${token.slice(0, index)}${char}${token.slice(index + 1)}`;
        expect(await decryptFileProxyToken(tampered)).toBeNull();
    });

    it('rejects tokens that are not ours', async () => {
        expect(await decryptFileProxyToken('')).toBeNull();
        expect(await decryptFileProxyToken('not-a-token')).toBeNull();
        expect(await decryptFileProxyToken('A'.repeat(64))).toBeNull();
    });
});

describe('getFileProxyToken', () => {
    it.each([
        ['~gitbook/file/abc_-1/report.pdf', 'abc_-1'],
        ['/~gitbook/file/abc/report.pdf', 'abc'],
        ['/~gitbook/file/abc/report.pdf/', 'abc'],
        ['~gitbook/file/abc', null],
        ['~gitbook/file/abc/report.pdf/extra', null],
        ['~gitbook/file/a.b/report.pdf', null],
        ['page/~gitbook/file/abc/report.pdf', null],
        ['~gitbook/files/abc/report.pdf', null],
    ])('parses %s', (pathname, expected) => {
        expect(getFileProxyToken(pathname)).toBe(expected);
    });
});

describe('resolveContentRef for files', () => {
    function space(id: string, published: string) {
        return {
            id,
            organization: 'org',
            revision: `rev-${id}`,
            urls: { app: `https://app.gitbook.com/s/${id}`, published },
        } as unknown as Space;
    }

    function revision(id: string) {
        return {
            id: `rev-${id}`,
            pages: [],
            files: [{ ...pdf, id: `file-${id}` }],
        } as unknown as Revision;
    }

    const other = space('other', 'https://other.gitbook.io/');
    const context = {
        ...siteContext(SiteVisibility.VisitorAuth),
        // Not part of the site, like a space a reusable content comes from.
        structure: { type: 'siteSpaces', structure: [] },
        organizationId: 'org',
        space: space('current', 'https://docs.example.com/section/'),
        revision: revision('current'),
        revisionId: 'rev-current',
        shareKey: undefined,
        dataFetcher: {
            getSpace: async () => ({ data: other }),
            getRevision: async () => ({ data: revision('other') }),
            getChangeRequest: async () => ({ error: { code: 404, message: 'Not found' } }),
        } as unknown as GitBookDataFetcher,
    } as unknown as GitBookAnyContext;

    it.each([
        ['the current space', { kind: 'file', file: 'file-current' }, 'current'],
        ['another space', { kind: 'file', file: 'file-other', space: 'other' }, 'other'],
    ] as const)('links a file of %s to this site', async (_label, ref, spaceId) => {
        const resolved = await resolveContentRef(ref, context);

        expect(resolved?.href).toStartWith('https://docs.example.com/section/~gitbook/file/');
        expect(resolved?.text).toBe(pdf.name);
        const token = getFileProxyToken(
            new URL(resolved?.href ?? '').pathname.slice('/section'.length)
        );
        expect(await decryptFileProxyToken(token ?? '')).toEqual({
            siteId: 'site-1',
            siteSpaceId: 'site-space-1',
            spaceId,
            revisionId: `rev-${spaceId}`,
            fileId: `file-${spaceId}`,
        });
    });

    it('loads images from their storage URL, as the image resizer has no session', async () => {
        const resolved = await resolveContentRef({ kind: 'file', file: 'file-current' }, context);

        expect(resolved?.href).toStartWith('https://docs.example.com/section/~gitbook/file/');
        expect(resolved?.imageURL).toBe(pdf.downloadURL);
    });
});
