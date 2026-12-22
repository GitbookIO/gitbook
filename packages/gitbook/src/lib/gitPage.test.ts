import { describe, expect, it } from 'bun:test';

import type { Space } from '@gitbook/api';

import { findGitPageSpace, findPageByGitPath, getGitSyncDirectory } from './gitPage';

const space = (value: object) => value as Pick<Space, 'gitSync' | 'previousGitSync'>;

describe('getGitSyncDirectory', () => {
    it('reads the directory of a space synchronized by its site, the root being empty', () => {
        expect(
            getGitSyncDirectory(
                space({
                    gitSync: {
                        parentInstallationId: 'site',
                        installationProjectDirectory: './docs/api/',
                    },
                })
            )
        ).toBe('docs/api');
        expect(getGitSyncDirectory(space({ gitSync: { parentInstallationId: 'site' } }))).toBe('');
    });

    it('reads the directory a disconnected space last synchronized', () => {
        expect(
            getGitSyncDirectory(space({ previousGitSync: { url: 'u', projectDirectory: 'docs' } }))
        ).toBe('docs');
        expect(
            getGitSyncDirectory(space({ previousGitSync: { url: 'u', projectDirectory: '' } }))
        ).toBe('');
    });

    it('skips spaces synchronized on their own, or whose directory is not known', () => {
        expect(
            getGitSyncDirectory(space({ gitSync: { installationProjectDirectory: 'docs' } }))
        ).toBeNull();
        expect(getGitSyncDirectory(space({ previousGitSync: { url: 'u' } }))).toBeNull();
        expect(getGitSyncDirectory(space({}))).toBeNull();
    });
});

describe('findGitPageSpace', () => {
    const spaces = [
        { id: 'root', directory: '' },
        { id: 'docs', directory: 'docs' },
        { id: 'api', directory: 'docs/api' },
        { id: 'standalone', directory: null },
    ];

    it('picks the longest directory containing the path, with the root space last', () => {
        expect(findGitPageSpace('docs/api/auth.md', spaces)?.id).toBe('api');
        expect(findGitPageSpace('docs/setup.md', spaces)?.id).toBe('docs');
        expect(findGitPageSpace('docs-old/setup.md', spaces)?.id).toBe('root');
    });

    it('finds no owner without a root space, or when distinct spaces share a directory', () => {
        expect(findGitPageSpace('other.md', [{ id: 'docs', directory: 'docs' }])).toBeNull();
        expect(
            findGitPageSpace('docs/setup.md', [
                { id: 'a', directory: 'docs' },
                { id: 'b', directory: 'docs' },
            ])
        ).toBeNull();
        expect(
            findGitPageSpace('docs/setup.md', [
                { id: 'a', directory: 'docs' },
                { id: 'a', directory: 'docs' },
            ])?.id
        ).toBe('a');
    });
});

describe('findPageByGitPath', () => {
    it('matches nested pages, directory READMEs, and rejects ambiguous paths', () => {
        const pages = [
            { id: 'root', git: { path: 'api/README.md' }, pages: [] },
            {
                id: 'group',
                pages: [
                    { id: 'auth', git: { path: 'api/auth.md' }, pages: [] },
                    { id: 'readme', git: { path: 'api/11.8/README.md' }, pages: [] },
                ],
            },
        ];

        expect(findPageByGitPath(pages, 'api/auth.md')?.id).toBe('auth');
        expect(findPageByGitPath(pages, 'api/11.8/')?.id).toBe('readme');
        expect(findPageByGitPath(pages, 'api/missing.md')).toBeNull();
        expect(
            findPageByGitPath(
                [
                    { id: 'first', git: { path: 'api/auth.md' } },
                    { id: 'second', git: { path: 'api/auth.md' } },
                ],
                'api/auth.md'
            )
        ).toBeNull();
    });
});
