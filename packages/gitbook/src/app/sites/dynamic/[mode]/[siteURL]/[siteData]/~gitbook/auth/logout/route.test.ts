import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { NextRequest } from 'next/server';

import { GET } from './route';
import * as appUtils from '@/app/utils';
import type { GitBookSiteContext } from '@/lib/context';

const LOGOUT_URL = 'https://docs.example.com/~gitbook/auth/logout';
const PARAMS = { mode: 'url-host', siteURL: '', siteData: '' } as const;

let contextSpy: ReturnType<typeof spyOn<typeof appUtils, 'getDynamicSiteContext'>>;
let siteURLDataSpy: ReturnType<typeof spyOn<typeof appUtils, 'getSiteURLDataFromParams'>>;

beforeEach(() => {
    contextSpy = spyOn(appUtils, 'getDynamicSiteContext').mockResolvedValue({
        context: {
            site: { urls: {} },
            linker: {
                toPathInSite: (path: string) => `/${path}`,
                toAbsoluteURL: (path: string) => `https://docs.example.com${path}`,
            },
        } as unknown as GitBookSiteContext,
        visitorAuthClaims: {},
    });
    siteURLDataSpy = spyOn(appUtils, 'getSiteURLDataFromParams').mockReturnValue({
        siteBasePath: '/',
    } as ReturnType<typeof appUtils.getSiteURLDataFromParams>);
});

afterEach(() => {
    contextSpy.mockRestore();
    siteURLDataSpy.mockRestore();
});

function logout(headers: Record<string, string>) {
    return GET(new NextRequest(LOGOUT_URL, { headers }), { params: Promise.resolve(PARAMS) });
}

function navigation(site: string, dest: string) {
    return { 'sec-fetch-site': site, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': dest };
}

describe('visitor logout route', () => {
    it.each([
        [
            'an <img>',
            {
                'sec-fetch-site': 'cross-site',
                'sec-fetch-mode': 'no-cors',
                'sec-fetch-dest': 'image',
            },
        ],
        [
            'a fetch',
            { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' },
        ],
        ['a cross-site <iframe>', navigation('cross-site', 'iframe')],
        ['a same-site <iframe>', navigation('same-site', 'iframe')],
        [
            'an <img> with Sec-Fetch-Mode stripped',
            { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'image' },
        ],
        ['an <object> navigation', navigation('cross-site', 'object')],
    ])('refuses %s without clearing the session', async (_, headers) => {
        const response = await logout(headers);

        expect(response.status).toBe(403);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(response.headers.get('set-cookie')).toBeNull();
        expect(contextSpy).not.toHaveBeenCalled();
    });

    it.each([
        ['a same-origin link', navigation('same-origin', 'document')],
        ['a portal redirecting from another site', navigation('cross-site', 'document')],
        ['a typed URL', navigation('none', 'document')],
        ['a same-origin <iframe> in an embed', navigation('same-origin', 'iframe')],
        ['a client without Fetch Metadata', {}],
    ])('logs out on %s', async (_, headers) => {
        const response = await logout(headers);

        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toBe('https://docs.example.com/');
        expect(response.headers.get('set-cookie')).toContain('Max-Age=0');
    });

    it('ignores a router prefetch', async () => {
        const response = await logout({ 'next-router-prefetch': '1' });

        expect(response.status).toBe(204);
        expect(response.headers.get('set-cookie')).toBeNull();
    });
});
