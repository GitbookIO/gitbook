import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import { NextRequest } from 'next/server';

import { GET as login } from './login/route';
import { GET as logout } from './logout/route';
import * as appUtils from '@/app/utils';
import type { GitBookSiteContext } from '@/lib/context';
import { createLinker } from '@/lib/links';
import { getVisitorAuthCookieName } from '@/lib/visitors';

const auth0 =
    'https://integrations.gitbook.com/v1/integrations/VA-Auth0/installations/i/sites/s/visitor-auth';
const sharedRoot = 'https://docs.example.com/docs/key/';
const params = Promise.resolve({ mode: 'url-host', siteURL: '', siteData: '' } as const);

function site({ endpoint = auth0, shareKey = 'key' } = {}) {
    const siteBasePath = shareKey ? '/docs/' + shareKey + '/' : '/docs/';
    const linker = createLinker({
        protocol: 'https:',
        host: 'docs.example.com',
        siteBasePath,
        spaceBasePath: siteBasePath + 'en/',
    });
    const context = spyOn(appUtils, 'getDynamicSiteContext').mockResolvedValue({
        context: {
            site: { urls: { login: endpoint, logout: endpoint + '?action=logout' } },
            shareKey: shareKey || undefined,
            linker,
        } as GitBookSiteContext,
        visitorAuthClaims: {},
    });
    const data = spyOn(appUtils, 'getSiteURLDataFromParams').mockReturnValue({
        siteBasePath,
    } as ReturnType<typeof appUtils.getSiteURLDataFromParams>);
    return () => {
        context.mockRestore();
        data.mockRestore();
    };
}

let restore: () => void;
afterEach(() => restore());

describe('visitor login', () => {
    it.each([
        ['', sharedRoot],
        ['?location=%2Fstaff%3Fteam%3Done', sharedRoot + 'staff?team=one'],
        ['?location=../other', sharedRoot],
    ])(
        'redirects a shared site to Auth0 with the correct return URL for login%s',
        async (query, expected) => {
            restore = site();
            const response = await login(
                new NextRequest(sharedRoot + '~gitbook/auth/login' + query),
                { params }
            );
            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toBe(
                auth0 + '?location=' + encodeURIComponent(expected)
            );
        }
    );

    it.each([
        ['a public site', auth0, ''],
        ['another integration', auth0.replace('VA-Auth0', 'oidc'), 'key'],
        [
            'a custom endpoint',
            auth0.replace('integrations.gitbook.com', 'other.example.com'),
            'key',
        ],
    ])('keeps the return path relative for %s', async (_, endpoint, shareKey) => {
        restore = site({ endpoint, shareKey });
        const root = shareKey ? sharedRoot : 'https://docs.example.com/docs/';
        const response = await login(
            new NextRequest(root + '~gitbook/auth/login?location=/staff'),
            { params }
        );
        expect(response.headers.get('location')).toBe(endpoint + '?location=%2Fstaff');
    });
});

it('clears the shared session and sends Auth0 logout back to the shared root', async () => {
    restore = site();
    const response = await logout(new NextRequest(sharedRoot + '~gitbook/auth/logout'), { params });
    expect(response.status).toBe(307);
    const target = new URL(response.headers.get('location') ?? '');
    expect(target.origin + target.pathname).toBe(auth0);
    expect(Object.fromEntries(target.searchParams)).toStrictEqual({
        action: 'logout',
        location: sharedRoot,
    });
    expect(response.headers.get('set-cookie')).toContain(
        getVisitorAuthCookieName('/docs/key/') + '=;'
    );
    expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
});
